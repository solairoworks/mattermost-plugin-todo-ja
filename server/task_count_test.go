// Added in this fork: tests for counting the open todos of a person.

package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

// The same cases as getDueBand in webapp/src/task_dates.test.js, seen from a time zone in which
// it is already the next day compared with UTC.
func TestDueBand(t *testing.T) {
	tokyo, err := time.LoadLocation("Asia/Tokyo")
	require.NoError(t, err)
	now := time.Date(2026, 12, 21, 8, 30, 0, 0, tokyo)

	for _, tc := range []struct{ date, clock, want string }{
		{"", "", dueBandNone},
		{"broken", "", dueBandNone},
		{"2026-12-20", "", dueBandExpired},
		{"2026-12-21", "", dueBandToday},
		{"2026-12-21", "08:29", dueBandExpired},
		{"2026-12-21", "18:00", dueBandToday},
		{"2026-12-22", "00:00", dueBandTomorrow},
		{"2026-12-23", "", dueBandDayAfter},
		{"2026-12-24", "", dueBandWithin7},
		{"2026-12-28", "", dueBandWithin7},
		{"2026-12-29", "", dueBandThisMonth},
		{"2026-12-31", "", dueBandThisMonth},
		{"2027-01-01", "", dueBandDefaultAll},
		{"2027-12-25", "", dueBandDefaultAll},
	} {
		assert.Equal(t, tc.want, dueBand(TaskMeta{DueDate: tc.date, DueTime: tc.clock}, now), "%s %s", tc.date, tc.clock)
	}
}

// Days are counted on the calendar: the day the clocks change has 23 or 25 hours.
func TestDueBandAcrossClockChange(t *testing.T) {
	newYork, err := time.LoadLocation("America/New_York")
	require.NoError(t, err)
	now := time.Date(2026, 3, 7, 23, 30, 0, 0, newYork)
	assert.Equal(t, dueBandTomorrow, dueBand(TaskMeta{DueDate: "2026-03-08"}, now))
	assert.Equal(t, dueBandDayAfter, dueBand(TaskMeta{DueDate: "2026-03-09"}, now))
}

// addCountedTodos gives "worker" three open todos (own, received, accepted) and one sent to
// someone else, which does not count.
func addCountedTodos(t *testing.T, lm ListManager, worker, boss string) {
	t.Helper()
	_, err := lm.AddIssue(worker, "secret own", "", "", "", TaskMeta{Rank: "A", DueDate: "2000-01-01"})
	require.NoError(t, err)
	_, _, err = lm.SendIssue(boss, worker, "secret waiting", "", "", "", TaskMeta{Rank: "S"})
	require.NoError(t, err)
	acceptedID, _, err := lm.SendIssue(boss, worker, "secret accepted", "", "", "", TaskMeta{Rank: "A"})
	require.NoError(t, err)
	_, _, _, err = lm.AcceptIssue(worker, acceptedID)
	require.NoError(t, err)
	_, _, err = lm.SendIssue(worker, boss, "secret sent", "", "", "", TaskMeta{})
	require.NoError(t, err)
}

func TestGetTaskCounts(t *testing.T) {
	p, _ := newSelfAssignmentPlugin(t)
	addCountedTodos(t, p.listManager, "worker", "boss")

	counts, err := p.listManager.GetTaskCounts("worker", time.Now())
	require.NoError(t, err)
	assert.Equal(t, &TaskCounts{
		Total:   3,
		Pending: 1,
		Ranks:   map[string]int{"A": 2, "S": 1},
		Due:     map[string]int{dueBandExpired: 1, dueBandNone: 2},
	}, counts)

	none, err := p.listManager.GetTaskCounts("nobody", time.Now())
	require.NoError(t, err)
	assert.Zero(t, none.Total)
}

func mockViewer(api *plugintest.API, user *model.User) {
	calls := []*mock.Call{}
	for _, call := range api.ExpectedCalls {
		if call.Method != "GetUser" {
			calls = append(calls, call)
		}
	}
	api.ExpectedCalls = calls
	api.On("GetUser", mock.AnythingOfType("string")).Return(user, nil)
}

func TestHandleTaskCounts(t *testing.T) {
	viewerID, workerID := model.NewId(), model.NewId()

	request := func(t *testing.T, roles, body string) (int, map[string]TaskCounts) {
		p, api := newSelfAssignmentPlugin(t)
		mockViewer(api, &model.User{Id: viewerID, Roles: roles})
		addCountedTodos(t, p.listManager, workerID, "boss")

		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodPost, "/task_counts", strings.NewReader(body))
		r.Header.Set("Mattermost-User-ID", viewerID)
		p.handleTaskCounts(w, r)
		assert.NotContains(t, w.Body.String(), "secret")

		var resp struct {
			Counts map[string]TaskCounts `json:"counts"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
		return w.Code, resp.Counts
	}

	none := TaskCounts{Ranks: map[string]int{}, Due: map[string]int{}}
	some := TaskCounts{
		Total:   3,
		Pending: 1,
		Ranks:   map[string]int{"A": 2, "S": 1},
		Due:     map[string]int{dueBandExpired: 1, dueBandNone: 2},
	}
	both := `{"user_ids":["` + viewerID + `","` + workerID + `"]}`

	code, counts := request(t, model.SystemUserRoleId, both)
	assert.Equal(t, http.StatusOK, code)
	assert.Equal(t, map[string]TaskCounts{viewerID: none, workerID: some}, counts)

	code, counts = request(t, model.SystemGuestRoleId, both)
	assert.Equal(t, http.StatusOK, code)
	assert.Equal(t, map[string]TaskCounts{viewerID: none}, counts, "a guest only sees the own number")

	tooMany := `{"user_ids":["` + strings.Repeat(workerID+`","`, MaxTaskCountUsers) + workerID + `"]}`
	for _, body := range []string{`{`, `null`, `{}`, `{"user_ids":["` + workerID + `_out"]}`, tooMany} {
		code, _ = request(t, model.SystemUserRoleId, body)
		assert.Equal(t, http.StatusBadRequest, code)
	}
}

func TestStatusCommand(t *testing.T) {
	run := func(t *testing.T, viewer *model.User, args ...string) string {
		p, api := newSelfAssignmentPlugin(t)
		mockViewer(api, viewer)
		addCountedTodos(t, p.listManager, "worker", "boss")

		var text string
		api.On("SendEphemeralPost", viewer.Id, mock.Anything).Run(func(a mock.Arguments) {
			text = a.Get(1).(*model.Post).Message
		}).Return(nil)
		_, err := p.runStatusCommand(args, &model.CommandArgs{UserId: viewer.Id})
		require.NoError(t, err)
		return text
	}

	member := &model.User{Id: "viewer", Username: "name_viewer", Roles: model.SystemUserRoleId, Locale: "ja"}
	guest := &model.User{Id: "viewer", Username: "name_viewer", Roles: model.SystemGuestRoleId, Locale: "ja"}

	assert.Equal(t, `**@name_worker さんのタスク: 3件**（未承認1件含む）

| ランク | 件数 |
|:--|--:|
| S | 1 |
| A | 2 |

| 期限 | 件数 |
|:--|--:|
| 期限切れ | 1 |
| 期限なし | 2 |`, run(t, member, "@name_worker"))

	empty := translate(localeJA, "command.status.empty", "name_viewer")
	assert.Equal(t, empty, run(t, member))
	assert.Equal(t, empty, run(t, guest))
	assert.Equal(t, translate(localeJA, "command.status.guest"), run(t, guest, "@name_worker"))
	assert.Equal(t, translate(localeJA, "command.status.too_many_args"), run(t, member, "@a", "@b"))
}

func TestStatusCommandUnknownUser(t *testing.T) {
	api := &plugintest.API{}
	api.On("GetUser", "viewer").Return(&model.User{Id: "viewer"}, nil)
	api.On("GetUserByUsername", "nobody").Return(nil, model.NewAppError("", "", nil, "", http.StatusNotFound))
	api.On("SendEphemeralPost", "viewer", mock.MatchedBy(func(post *model.Post) bool {
		return post.Message == translate(localeEN, "command.status.invalid_user")
	})).Return(nil).Once()
	p := &Plugin{tracker: noopTracker{}}
	p.SetAPI(api)

	_, appErr := p.ExecuteCommand(&plugin.Context{}, &model.CommandArgs{UserId: "viewer", Command: "/todo status @Nobody"})
	assert.Nil(t, appErr)
	api.AssertExpectations(t)
}

func TestStatusLabelsAreTranslated(t *testing.T) {
	for _, locale := range []string{localeEN, localeJA} {
		for _, band := range append(append([]string{}, dueBands...), dueBandNone) {
			key := "command.status.due." + band
			assert.NotEqual(t, key, translate(locale, key))
		}
	}
}
