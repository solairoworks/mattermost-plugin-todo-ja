// Added in this fork: tests for assigning a todo to oneself.

package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/mattermost/mattermost/server/public/pluginapi/experimental/telemetry"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

type noopTracker struct{}

func (noopTracker) TrackEvent(string, map[string]interface{}) error { return nil }

func (noopTracker) TrackUserEvent(string, string, map[string]interface{}) error { return nil }

func (noopTracker) ReloadConfig(telemetry.TrackerConfig) {}

func newSelfAssignmentPlugin(t *testing.T) (*Plugin, *plugintest.API) {
	t.Helper()
	api, _ := newMemoryKVAPI(t)
	api.On("PublishWebSocketEvent", mock.Anything, mock.Anything, mock.Anything).Return()
	api.On("GetUserByUsername", mock.AnythingOfType("string")).Return(
		func(username string) (*model.User, *model.AppError) {
			return &model.User{Id: strings.TrimPrefix(username, "name_"), Username: username}, nil
		})

	p := &Plugin{}
	p.SetAPI(api)
	p.tracker = noopTracker{}
	p.listManager = NewListManager(api, func() int { return 30 })
	return p, api
}

func listIDs(t *testing.T, lm ListManager, userID, listID string) []string {
	t.Helper()
	issues, err := lm.GetIssueList(userID, listID)
	require.NoError(t, err)
	ids := make([]string, 0, len(issues))
	for _, issue := range issues {
		ids = append(ids, issue.ID)
	}
	return ids
}

func TestHandleAddForSelfDoesNotNotify(t *testing.T) {
	const userID = "me"

	for name, body := range map[string]string{
		"no assignee":   `{"message":"task","post_id":"post1"}`,
		"self assignee": `{"message":"task","post_id":"post1","send_to":"name_me"}`,
	} {
		t.Run(name, func(t *testing.T) {
			p, api := newSelfAssignmentPlugin(t)

			req := httptest.NewRequest(http.MethodPost, "/add", strings.NewReader(body))
			req.Header.Set("Mattermost-User-ID", userID)
			w := httptest.NewRecorder()
			p.handleAdd(w, req)

			assert.Equal(t, http.StatusOK, w.Code)
			assert.Len(t, listIDs(t, p.listManager, userID, MyListKey), 1)
			assert.Empty(t, listIDs(t, p.listManager, userID, InListKey))
			assert.Empty(t, listIDs(t, p.listManager, userID, OutListKey))
			// No thread reply and no bot DM for a todo kept for oneself.
			api.AssertNotCalled(t, "GetPost", mock.Anything)
			api.AssertNotCalled(t, "CreatePost", mock.Anything)
		})
	}
}

func TestChangeAssignmentToSelf(t *testing.T) {
	const userID = "me"
	const other = "other"

	t.Run("unassigned own todo stays in my list only", func(t *testing.T) {
		p, api := newSelfAssignmentPlugin(t)
		issue, err := p.listManager.AddIssue(userID, "task", "", "", "", TaskMeta{})
		require.NoError(t, err)

		req := httptest.NewRequest(http.MethodPost, "/change_assignment",
			strings.NewReader(`{"id":"`+issue.ID+`","send_to":"name_me"}`))
		req.Header.Set("Mattermost-User-ID", userID)
		w := httptest.NewRecorder()
		p.handleChangeAssignment(w, req)

		assert.Equal(t, http.StatusOK, w.Code)
		assert.Equal(t, []string{issue.ID}, listIDs(t, p.listManager, userID, MyListKey))
		assert.Empty(t, listIDs(t, p.listManager, userID, InListKey))
		assert.Empty(t, listIDs(t, p.listManager, userID, OutListKey))
		api.AssertNotCalled(t, "CreatePost", mock.Anything)
	})

	t.Run("todo sent to someone else comes back to my list", func(t *testing.T) {
		p, _ := newSelfAssignmentPlugin(t)
		_, _, err := p.listManager.SendIssue(userID, other, "task", "", "", "", TaskMeta{})
		require.NoError(t, err)
		outIDs := listIDs(t, p.listManager, userID, OutListKey)
		require.Len(t, outIDs, 1)

		issue, oldOwner, receiverIssueID, _, err := p.listManager.ChangeAssignment(outIDs[0], userID, userID)
		require.NoError(t, err)
		require.NotNil(t, issue)
		assert.Equal(t, other, oldOwner)
		assert.Empty(t, receiverIssueID)
		assert.Equal(t, outIDs, listIDs(t, p.listManager, userID, MyListKey))
		assert.Empty(t, listIDs(t, p.listManager, userID, InListKey))
		assert.Empty(t, listIDs(t, p.listManager, userID, OutListKey))
		assert.Empty(t, listIDs(t, p.listManager, other, InListKey))
	})
}
