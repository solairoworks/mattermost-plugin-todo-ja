// Added in this fork: tests for searching the members of a team the user has not joined.

package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

var notFound = model.NewAppError("test", "not_found", nil, "", http.StatusNotFound)

type teamUsersCase struct {
	team         *model.Team
	guest        bool
	member       bool
	leftTeam     bool
	noPermission *model.Permission
	hideFullName bool
	users        []*model.User
}

// search sends a request for the case's team and returns the response.
func (c teamUsersCase) search(t *testing.T, teamID, term string) *httptest.ResponseRecorder {
	t.Helper()
	api := &plugintest.API{}
	roles := model.SystemUserRoleId
	if c.guest {
		roles = model.SystemGuestRoleId
	}
	api.On("GetUser", "me").Return(&model.User{Id: "me", Roles: roles}, nil).Maybe()
	api.On("HasPermissionTo", "me", mock.Anything).Return(func(_ string, permission *model.Permission) bool {
		return c.noPermission == nil || permission.Id != c.noPermission.Id
	}).Maybe()
	if c.team == nil {
		api.On("GetTeam", mock.Anything).Return(nil, notFound).Maybe()
	} else {
		api.On("GetTeam", teamID).Return(c.team, nil).Maybe()
	}
	switch {
	case c.leftTeam:
		api.On("GetTeamMember", teamID, "me").Return(&model.TeamMember{DeleteAt: 1}, nil).Maybe()
	case c.member:
		api.On("GetTeamMember", teamID, "me").Return(&model.TeamMember{}, nil).Maybe()
	default:
		api.On("GetTeamMember", teamID, "me").Return(nil, notFound).Maybe()
	}
	config := &model.Config{}
	config.PrivacySettings.ShowFullName = model.NewPointer(!c.hideFullName)
	api.On("GetConfig").Return(config).Maybe()
	api.On("GetUsers", mock.Anything).Return(func(options *model.UserGetOptions) ([]*model.User, *model.AppError) {
		assert.Equal(t, teamID, options.InTeamId)
		assert.True(t, options.Active)
		start := min(options.Page*options.PerPage, len(c.users))
		return c.users[start:min(start+options.PerPage, len(c.users))], nil
	}).Maybe()

	p := &Plugin{}
	p.SetAPI(api)
	p.initializeAPI()

	query := url.Values{"team_id": {teamID}, "term": {term}}
	r := httptest.NewRequest(http.MethodGet, "/team_users?"+query.Encode(), nil)
	r.Header.Set("Mattermost-User-ID", "me")
	w := httptest.NewRecorder()
	p.ServeHTTP(nil, w, r)
	return w
}

func usernames(t *testing.T, w *httptest.ResponseRecorder) []string {
	t.Helper()
	require.Equal(t, http.StatusOK, w.Code)
	var users []TeamUser
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &users))
	names := []string{}
	for _, user := range users {
		names = append(names, user.Username)
	}
	return names
}

func TestTeamUsersAccess(t *testing.T) {
	open := &model.Team{AllowOpenInvite: true}
	private := &model.Team{}
	for name, test := range map[string]struct {
		teamUsersCase
		allowed bool
	}{
		"public team":                            {teamUsersCase{team: open}, true},
		"private team":                           {teamUsersCase{team: private}, false},
		"private team of the user":               {teamUsersCase{team: private, member: true}, true},
		"private team the user left":             {teamUsersCase{team: private, leftTeam: true}, false},
		"archived public team":                   {teamUsersCase{team: &model.Team{AllowOpenInvite: true, DeleteAt: 1}}, false},
		"missing team":                           {teamUsersCase{}, false},
		"guest":                                  {teamUsersCase{team: open, guest: true}, false},
		"public teams hidden by permissions":     {teamUsersCase{team: open, noPermission: model.PermissionListPublicTeams}, false},
		"other members hidden from the user":     {teamUsersCase{team: open, noPermission: model.PermissionViewMembers}, false},
		"other members hidden, team of the user": {teamUsersCase{team: open, member: true, noPermission: model.PermissionViewMembers}, false},
	} {
		t.Run(name, func(t *testing.T) {
			w := test.search(t, model.NewId(), "")
			if test.allowed {
				assert.Equal(t, http.StatusOK, w.Code)
				assert.JSONEq(t, "[]", w.Body.String())
			} else {
				assert.Equal(t, http.StatusForbidden, w.Code)
			}
		})
	}

	t.Run("invalid team ID", func(t *testing.T) {
		assert.Equal(t, http.StatusForbidden, teamUsersCase{team: open}.search(t, "x", "").Code)
	})
}

func TestTeamUsersSearch(t *testing.T) {
	c := teamUsersCase{
		team: &model.Team{AllowOpenInvite: true},
		users: []*model.User{
			{Id: "1", Username: "hanako", FirstName: "花子", LastName: "山田", Email: "secret@example.com", Position: "Lead"},
			{Id: "2", Username: "taro", Nickname: "Taro-chan", FirstName: "太郎", LastName: "山田"},
			{Id: "3", Username: "gone", DeleteAt: 1},
		},
	}
	id := model.NewId()

	assert.Equal(t, []string{"hanako", "taro"}, usernames(t, c.search(t, id, "")))
	assert.Equal(t, []string{"hanako"}, usernames(t, c.search(t, id, "@HANA")))
	assert.Equal(t, []string{"taro"}, usernames(t, c.search(t, id, "chan")))
	assert.Equal(t, []string{"hanako", "taro"}, usernames(t, c.search(t, id, "山田")))
	assert.Equal(t, []string{"taro"}, usernames(t, c.search(t, id, "山田 太郎")))
	assert.Empty(t, usernames(t, c.search(t, id, "secret")))
	assert.NotContains(t, c.search(t, id, "").Body.String(), "secret")

	c.hideFullName = true
	assert.Empty(t, usernames(t, c.search(t, id, "山田")))
	assert.NotContains(t, c.search(t, id, "").Body.String(), "山田")
}

func TestTeamUsersPaging(t *testing.T) {
	c := teamUsersCase{team: &model.Team{AllowOpenInvite: true}}
	for i := 0; i < 2*teamUsersPageSize; i++ {
		c.users = append(c.users, &model.User{Username: fmt.Sprintf("user%03d", i)})
	}
	id := model.NewId()
	assert.Len(t, usernames(t, c.search(t, id, "")), teamUsersLimit)
	assert.Equal(t, []string{"user399"}, usernames(t, c.search(t, id, "399")))
	assert.Empty(t, usernames(t, c.search(t, id, "nobody")))
}
