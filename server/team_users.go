// Added in this fork: searches the members of a team the user has not joined, for the team selector
// of the assignee popup. Mattermost itself only lets members of a team search its users.

package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/mattermost/mattermost/server/public/model"
)

const (
	// teamUsersLimit is the number of users returned for one search, as in Mattermost's own autocomplete.
	teamUsersLimit = 100

	// teamUsersPageSize is the number of members read at once while searching.
	teamUsersPageSize = 200
)

var errTeamNotSearchable = errors.New("the members of this team cannot be searched")

// TeamUser is the part of a user's profile that the user selector shows.
type TeamUser struct {
	ID                string `json:"id"`
	Username          string `json:"username"`
	Nickname          string `json:"nickname"`
	FirstName         string `json:"first_name"`
	LastName          string `json:"last_name"`
	Position          string `json:"position"`
	LastPictureUpdate int64  `json:"last_picture_update"`
}

// handleTeamUsers returns the active members of the team team_id that match term.
func (p *Plugin) handleTeamUsers(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	teamID := r.URL.Query().Get("team_id")

	// The answer is the same whether the team is private, archived or missing, so that it does not
	// tell which private teams exist.
	if !p.canSearchTeamUsers(userID, teamID) {
		p.handleErrorWithCode(w, http.StatusForbidden, "Unable to search team users", errTeamNotSearchable)
		return
	}

	users, appErr := p.searchTeamUsers(teamID, r.URL.Query().Get("term"))
	if appErr != nil {
		msg := "Unable to search team users"
		p.API.LogError(msg, "err", appErr.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, appErr)
		return
	}

	b, err := json.Marshal(users)
	if err != nil {
		p.handleErrorWithCode(w, http.StatusInternalServerError, "Unable to marshal team users", err)
		return
	}
	if _, err = w.Write(b); err != nil {
		p.API.LogError("Unable to write team users response", "err", err.Error())
	}
}

// canSearchTeamUsers reports whether userID may see the members of teamID: the team is one that
// anyone on the server can join, or one the user belongs to. The plugin API does not check the
// user's permissions, so everything is checked here.
func (p *Plugin) canSearchTeamUsers(userID, teamID string) bool {
	if !model.IsValidId(teamID) {
		return false
	}

	user, appErr := p.API.GetUser(userID)
	if appErr != nil || user.IsGuest() || !p.API.HasPermissionTo(userID, model.PermissionViewMembers) {
		return false
	}

	team, appErr := p.API.GetTeam(teamID)
	if appErr != nil || team.DeleteAt != 0 {
		return false
	}
	if team.AllowOpenInvite && p.API.HasPermissionTo(userID, model.PermissionListPublicTeams) {
		return true
	}

	member, appErr := p.API.GetTeamMember(teamID, userID)
	return appErr == nil && member.DeleteAt == 0
}

// searchTeamUsers reads the members page by page instead of using SearchUsers of the plugin API,
// which never looks at full names.
func (p *Plugin) searchTeamUsers(teamID, term string) ([]TeamUser, *model.AppError) {
	showFullName := p.showFullName()
	words := strings.Fields(strings.ToLower(term))
	users := []TeamUser{}

	for page := 0; ; page++ {
		members, appErr := p.API.GetUsers(&model.UserGetOptions{
			InTeamId: teamID,
			Active:   true,
			Page:     page,
			PerPage:  teamUsersPageSize,
		})
		if appErr != nil {
			return nil, appErr
		}

		for _, member := range members {
			user := newTeamUser(member, showFullName)
			if member.DeleteAt != 0 || !user.matches(words) {
				continue
			}
			users = append(users, user)
			if len(users) == teamUsersLimit {
				return users, nil
			}
		}

		if len(members) < teamUsersPageSize {
			return users, nil
		}
	}
}

// showFullName reports whether the server lets users see each other's full names.
func (p *Plugin) showFullName() bool {
	config := p.API.GetConfig()
	return config != nil && config.PrivacySettings.ShowFullName != nil && *config.PrivacySettings.ShowFullName
}

func newTeamUser(user *model.User, showFullName bool) TeamUser {
	teamUser := TeamUser{
		ID:                user.Id,
		Username:          user.Username,
		Nickname:          user.Nickname,
		Position:          user.Position,
		LastPictureUpdate: user.LastPictureUpdate,
	}
	if showFullName {
		teamUser.FirstName = user.FirstName
		teamUser.LastName = user.LastName
	}
	return teamUser
}

// matches reports whether every word is part of one of the user's names. Only names that are
// returned are compared, so a hidden full name cannot be guessed by searching.
func (u TeamUser) matches(words []string) bool {
	names := []string{u.Username, u.Nickname, u.FirstName, u.LastName}
	for _, word := range words {
		word = strings.TrimLeft(word, "@")
		found := false
		for _, name := range names {
			if strings.Contains(strings.ToLower(name), word) {
				found = true
				break
			}
		}
		if !found {
			return false
		}
	}
	return true
}
