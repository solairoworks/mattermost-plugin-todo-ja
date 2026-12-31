// Added in this fork: how many open todos a person has, without telling what they are.

package main

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
	_ "time/tzdata" // "today" must not depend on the time zone files of the server

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/pkg/errors"
)

// MaxTaskCountUsers is how many people one /task_counts request can ask about.
// It must match MAX_TASK_COUNT_USERS in webapp/src/task_counts.js.
const MaxTaskCountUsers = 100

// taskCountWorkers is how many people are counted at the same time.
const taskCountWorkers = 8

// dueBandNone counts the todos without a due date.
const dueBandNone = "none"

// TaskCounts is the number of open todos of a person, split by rank and by due date. Pending is
// the part of Total that the person has not accepted yet. Ranks and Due only hold the values that
// occur; the todos without a rank are under "".
type TaskCounts struct {
	Total   int            `json:"total"`
	Pending int            `json:"pending"`
	Ranks   map[string]int `json:"ranks"`
	Due     map[string]int `json:"due"`
}

// openRef is a todo in the lists of a person. pending means it is not accepted yet.
type openRef struct {
	issueID string
	pending bool
}

// dueBand must match getDueBand in webapp/src/task_dates.js. now carries the time zone of the
// person who looks at the counts.
func dueBand(m TaskMeta, now time.Time) string {
	due, err := time.ParseInLocation(dueDateLayout, m.DueDate, now.Location())
	if err != nil {
		return dueBandNone
	}

	// Both are midnight UTC, so that a day is always 24 hours.
	dueDay := time.Date(due.Year(), due.Month(), due.Day(), 0, 0, 0, 0, time.UTC)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	days := int(dueDay.Sub(today).Hours() / 24)

	switch {
	case days < 0:
		return dueBandExpired
	case days == 0:
		dueAt, err := time.ParseInLocation(dueDateLayout+" "+dueTimeLayout, m.DueDate+" "+m.DueTime, now.Location())
		if err == nil && dueAt.Before(now) {
			return dueBandExpired
		}
		return dueBandToday
	case days == 1:
		return dueBandTomorrow
	case days == 2:
		return dueBandDayAfter
	case days <= 7:
		return dueBandWithin7
	case due.Year() == now.Year() && due.Month() == now.Month():
		return dueBandThisMonth
	}
	return dueBandDefaultAll
}

// openRefs returns the todos userID has to do: the own ones and the received ones. An accepted
// todo is in both lists and is returned once; one that is only in the received list is waiting to
// be accepted. The todos sent to others are not included.
func (l *listManager) openRefs(userID string) ([]openRef, error) {
	seen := map[string]bool{}
	refs := []openRef{}
	for _, listID := range []string{MyListKey, InListKey} {
		list, err := l.store.GetList(userID, listID)
		if err != nil {
			return nil, err
		}
		for _, ir := range list {
			if !seen[ir.IssueID] {
				seen[ir.IssueID] = true
				refs = append(refs, openRef{issueID: ir.IssueID, pending: listID == InListKey})
			}
		}
	}
	return refs, nil
}

func (l *listManager) GetTaskCounts(userID string, now time.Time) (*TaskCounts, error) {
	refs, err := l.openRefs(userID)
	if err != nil {
		return nil, err
	}

	counts := &TaskCounts{Ranks: map[string]int{}, Due: map[string]int{}}
	for _, ref := range refs {
		issue, err := l.store.GetIssue(ref.issueID)
		if err != nil || issue == nil {
			continue
		}
		counts.Total++
		if ref.pending {
			counts.Pending++
		}
		counts.Ranks[issue.Rank]++
		counts.Due[dueBand(issue.TaskMeta, now)]++
	}
	return counts, nil
}

// canSeeTaskCounts reports whether viewer may see how many todos userID has: everyone may, except
// that guests only see their own.
func canSeeTaskCounts(viewer *model.User, userID string) bool {
	return viewer.Id == userID || !viewer.IsGuest()
}

type TaskCountsAPIRequest struct {
	UserIDs []string `json:"user_ids"`
}

func GetTaskCountsPayloadFromJSON(data io.Reader) (*TaskCountsAPIRequest, error) {
	body := &TaskCountsAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}
	return body, nil
}

func (r *TaskCountsAPIRequest) IsValid() error {
	if r == nil {
		return errors.New("invalid request body")
	}
	if len(r.UserIDs) == 0 {
		return errors.New("user_ids is required")
	}
	if len(r.UserIDs) > MaxTaskCountUsers {
		return errors.Errorf("user_ids can hold up to %d users", MaxTaskCountUsers)
	}
	for _, id := range r.UserIDs {
		// The IDs become part of a storage key.
		if !model.IsValidId(id) {
			return errors.New("invalid user id")
		}
	}
	return nil
}

// handleTaskCounts answers {"counts": {userID: TaskCounts}}. A person whose number is not known, or
// must not be shown, is left out.
func (p *Plugin) handleTaskCounts(w http.ResponseWriter, r *http.Request) {
	req, err := GetTaskCountsPayloadFromJSON(r.Body)
	if err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to get task counts payload from JSON", err)
		return
	}
	if err = req.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate task counts payload.", err)
		return
	}

	viewer, appErr := p.API.GetUser(r.Header.Get("Mattermost-User-ID"))
	if appErr != nil {
		p.API.LogError("Unable to get user", "err", appErr.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, "Unable to get user", appErr)
		return
	}

	counts := p.getTaskCountsOf(req.UserIDs, viewer)
	b, err := json.Marshal(map[string]interface{}{"counts": counts})
	if err != nil {
		p.handleErrorWithCode(w, http.StatusInternalServerError, "Unable to marshal task counts", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(b)
}

// getTaskCountsOf counts for several people at a time, because every todo is read on its own.
func (p *Plugin) getTaskCountsOf(userIDs []string, viewer *model.User) map[string]*TaskCounts {
	now := time.Now().In(viewer.GetTimezoneLocation())
	result := map[string]*TaskCounts{}
	var mu sync.Mutex
	var wg sync.WaitGroup
	slots := make(chan struct{}, taskCountWorkers)

	for _, userID := range userIDs {
		if !canSeeTaskCounts(viewer, userID) {
			continue
		}
		wg.Add(1)
		slots <- struct{}{}
		go func(userID string) {
			defer func() {
				<-slots
				wg.Done()
			}()
			counts, err := p.listManager.GetTaskCounts(userID, now)
			if err != nil {
				p.API.LogError("Unable to count the todos of a user", "err", err.Error())
				return
			}
			mu.Lock()
			defer mu.Unlock()
			result[userID] = counts
		}(userID)
	}
	wg.Wait()
	return result
}

// runStatusCommand shows how many open todos a person has, by rank and by due date. Without a
// user it shows the numbers of the person who runs it.
func (p *Plugin) runStatusCommand(args []string, extra *model.CommandArgs) (bool, error) {
	locale := p.getUserLocale(extra.UserId)
	if len(args) > 1 {
		p.postCommandResponse(extra, translate(locale, "command.status.too_many_args"))
		return false, nil
	}

	viewer, appErr := p.API.GetUser(extra.UserId)
	if appErr != nil {
		return false, appErr
	}
	user := viewer
	if len(args) == 1 {
		user, appErr = p.API.GetUserByUsername(strings.ToLower(strings.TrimPrefix(args[0], "@")))
		if appErr != nil {
			p.postCommandResponse(extra, translate(locale, "command.status.invalid_user"))
			return false, nil
		}
	}
	if !canSeeTaskCounts(viewer, user.Id) {
		p.postCommandResponse(extra, translate(locale, "command.status.guest"))
		return false, nil
	}

	counts, err := p.listManager.GetTaskCounts(user.Id, time.Now().In(viewer.GetTimezoneLocation()))
	if err != nil {
		return false, err
	}
	p.postCommandResponse(extra, formatTaskCounts(locale, user.Username, counts))
	return false, nil
}

// formatTaskCounts renders the counts as two tables. Ranks and due date bands without a todo are
// left out.
func formatTaskCounts(locale, username string, counts *TaskCounts) string {
	if counts.Total == 0 {
		return translate(locale, "command.status.empty", username)
	}

	text := translate(locale, "command.status.header", username, counts.Total)
	if counts.Pending > 0 {
		text += translate(locale, "command.status.pending", counts.Pending)
	}

	ranks := make([][2]string, 0, len(allRanks)+1)
	for _, rank := range allRanks {
		ranks = append(ranks, [2]string{rank, rank})
	}
	ranks = append(ranks, [2]string{"", translate(locale, "command.status.no_rank")})

	due := make([][2]string, 0, len(dueBands)+1)
	for _, band := range append(append([]string{}, dueBands...), dueBandNone) {
		due = append(due, [2]string{band, translate(locale, "command.status.due."+band)})
	}

	return text +
		countTable(translate(locale, "command.status.rank"), translate(locale, "command.status.count"), ranks, counts.Ranks) +
		countTable(translate(locale, "command.status.due"), translate(locale, "command.status.count"), due, counts.Due)
}

// countTable renders a Markdown table. rows holds the key in counts and the label of each row.
func countTable(title, countTitle string, rows [][2]string, counts map[string]int) string {
	table := "\n\n| " + title + " | " + countTitle + " |\n|:--|--:|"
	for _, row := range rows {
		if n := counts[row[0]]; n > 0 {
			table += "\n| " + row[1] + " | " + strconv.Itoa(n) + " |"
		}
	}
	return table
}
