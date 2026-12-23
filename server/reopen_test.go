// Added in this fork: tests for reopening a todo from the history.

package main

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

const (
	assignee  = "assignee"
	requester = "requester"
)

// sendAccepted sends a todo from requester to assignee, accepts it and returns the assignee's ID.
func sendAccepted(t *testing.T, lm ListManager) string {
	t.Helper()
	id, _, err := lm.SendIssue(requester, assignee, "task", "", "desc", "", TaskMeta{Rank: "A"})
	require.NoError(t, err)
	_, _, _, err = lm.AcceptIssue(assignee, id)
	require.NoError(t, err)
	return id
}

func TestReopenOwnIssue(t *testing.T) {
	for name, closeIssue := range map[string]func(ListManager, string) error{
		"completed": func(lm ListManager, id string) error {
			_, _, _, err := lm.CompleteIssue(assignee, id)
			return err
		},
		"deleted": func(lm ListManager, id string) error {
			_, _, _, _, err := lm.RemoveIssue(assignee, id, "")
			return err
		},
	} {
		t.Run(name, func(t *testing.T) {
			api, _ := newMemoryKVAPI(t)
			lm := NewListManager(api, nil)
			issue, err := lm.AddIssue(assignee, "own", "link", "desc", "post", TaskMeta{DueDate: "2026-12-31"})
			require.NoError(t, err)
			require.NoError(t, closeIssue(lm, issue.ID))
			require.True(t, getHistory(t, lm, assignee)[0].Restorable)

			result, err := lm.ReopenIssue(assignee, issue.ID)
			require.NoError(t, err)
			assert.Equal(t, name, result.Status)
			assert.Empty(t, result.RequesterID)
			assert.Equal(t, issue, result.Issue)
			assert.Equal(t, []string{issue.ID}, listIDs(t, lm, assignee, MyListKey))
			assert.Empty(t, getHistory(t, lm, assignee))

			_, err = lm.ReopenIssue(assignee, issue.ID)
			assert.ErrorIs(t, err, errNotRestorable)
		})
	}
}

func TestReopenReceivedIssue(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil)
	id := sendAccepted(t, lm)
	_, _, _, err := lm.CompleteIssue(assignee, id)
	require.NoError(t, err)

	own := getHistory(t, lm, assignee)
	require.Len(t, own, 1)
	assert.True(t, own[0].Restorable)
	assert.Nil(t, own[0].Restore, "the snapshot stays on the server")
	assert.False(t, getHistory(t, lm, requester)[0].Restorable)
	_, err = lm.ReopenIssue(requester, getHistory(t, lm, requester)[0].ID)
	assert.ErrorIs(t, err, errNotRestorable)

	result, err := lm.ReopenIssue(assignee, id)
	require.NoError(t, err)
	assert.Equal(t, requester, result.RequesterID)
	assert.True(t, result.Issue.Accepted)
	assert.Equal(t, "A", result.Issue.Rank)
	assert.Equal(t, []string{id}, listIDs(t, lm, assignee, MyListKey))
	assert.Equal(t, []string{id}, listIDs(t, lm, assignee, InListKey))
	assert.Len(t, listIDs(t, lm, requester, OutListKey), 1)
	assert.Empty(t, getHistory(t, lm, assignee))
	assert.Empty(t, getHistory(t, lm, requester))

	// The reopened todo behaves like before: completing it closes both copies.
	_, _, _, err = lm.CompleteIssue(assignee, id)
	require.NoError(t, err)
	assert.Empty(t, listIDs(t, lm, requester, OutListKey))
}

func TestNotRestorable(t *testing.T) {
	cases := map[string]func(t *testing.T, lm ListManager) (string, string){
		"declined request": func(t *testing.T, lm ListManager) (string, string) {
			id, _, err := lm.SendIssue(requester, assignee, "task", "", "", "", TaskMeta{})
			require.NoError(t, err)
			_, _, _, _, err = lm.RemoveIssue(assignee, id, "")
			require.NoError(t, err)
			return assignee, id
		},
		"completed by the requester": func(t *testing.T, lm ListManager) (string, string) {
			id := sendAccepted(t, lm)
			_, _, _, err := lm.CompleteIssue(requester, listIDs(t, lm, requester, OutListKey)[0])
			require.NoError(t, err)
			return assignee, id
		},
		"sent to someone else": func(t *testing.T, lm ListManager) (string, string) {
			sendAccepted(t, lm)
			outID := listIDs(t, lm, requester, OutListKey)[0]
			_, _, _, _, err := lm.RemoveIssue(requester, outID, "")
			require.NoError(t, err)
			return requester, outID
		},
	}
	for name, setup := range cases {
		t.Run(name, func(t *testing.T) {
			api, _ := newMemoryKVAPI(t)
			lm := NewListManager(api, nil)
			userID, id := setup(t, lm)
			for _, entry := range getHistory(t, lm, userID) {
				assert.False(t, entry.Restorable)
			}
			_, err := lm.ReopenIssue(userID, id)
			assert.ErrorIs(t, err, errNotRestorable)
		})
	}
}

func TestReopenNotices(t *testing.T) {
	p, api := newSelfAssignmentPlugin(t)
	p.BotUserID = "bot"
	posts := map[string]*model.Post{}
	var created []*model.Post
	api.On("GetDirectChannel", mock.AnythingOfType("string"), "bot").Return(
		func(userID, _ string) (*model.Channel, *model.AppError) {
			return &model.Channel{Id: "dm_" + userID}, nil
		})
	api.On("CreatePost", mock.Anything).Return(
		func(post *model.Post) (*model.Post, *model.AppError) {
			saved := post.Clone()
			saved.Id = "p" + strconv.Itoa(len(created))
			created = append(created, saved)
			posts[saved.Id] = saved
			return saved, nil
		})
	api.On("GetPost", mock.AnythingOfType("string")).Return(
		func(id string) (*model.Post, *model.AppError) {
			if post, ok := posts[id]; ok {
				return post.Clone(), nil
			}
			return nil, model.NewAppError("GetPost", "not_found", nil, "", http.StatusNotFound)
		})
	api.On("UpdatePost", mock.Anything).Return(
		func(post *model.Post) (*model.Post, *model.AppError) { return post, nil })

	call := func(handler http.HandlerFunc, id string) {
		req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"id":"`+id+`"}`))
		req.Header.Set("Mattermost-User-ID", assignee)
		w := httptest.NewRecorder()
		handler(w, req)
		require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	}
	last := func() *model.Post { return created[len(created)-1] }
	id := sendAccepted(t, p.listManager)

	call(p.handleComplete, id)
	require.Len(t, created, 1)
	notice := last()
	assert.Empty(t, notice.RootId)
	assert.NotContains(t, notice.Message, "@"+"name_requester ")

	call(p.handleReopen, id)
	require.Len(t, created, 2)
	assert.Equal(t, notice.Id, last().RootId)
	assert.Equal(t, CardTypeReopened, last().Props["cardType"])
	assert.Contains(t, last().Message, "@name_requester")
	assert.Contains(t, last().Props["message"], "@name_requester")

	// Completing and reopening again stays in the same thread.
	call(p.handleComplete, id)
	require.Len(t, created, 3)
	assert.Equal(t, notice.Id, last().RootId)
	assert.Equal(t, CardTypeCompleted, last().Props["cardType"])
	assert.Contains(t, last().Props["message"], "@name_requester")

	call(p.handleReopen, id)
	require.Len(t, created, 4)
	assert.Equal(t, notice.Id, last().RootId)

	// Deleting and restoring too.
	call(p.handleRemove, id)
	require.Len(t, created, 5)
	assert.Equal(t, notice.Id, last().RootId)
	assert.Equal(t, CardTypeDeleted, last().Props["cardType"])
	assert.Contains(t, last().Props["message"], "the Todo you requested")
	call(p.handleReopen, id)
	require.Len(t, created, 6)
	assert.Equal(t, notice.Id, last().RootId)

	// Without the first card (deleted by the requester) a new DM starts a new thread.
	delete(posts, notice.Id)
	call(p.handleComplete, id)
	require.Len(t, created, 7)
	assert.Empty(t, last().RootId)
	newNotice := last().Id
	call(p.handleReopen, id)
	assert.Equal(t, newNotice, last().RootId)
}

// The wording of a deletion depends on who reads it: the requester or the assignee.
func TestDeletedCardWording(t *testing.T) {
	for name, c := range map[string]struct{ actor, list, want string }{
		"deleted by the assignee":  {assignee, InListKey, "dm.deleted_todo_by_assignee_card"},
		"deleted by the requester": {requester, OutListKey, "dm.deleted_todo_card"},
	} {
		t.Run(name, func(t *testing.T) {
			p, api := newSelfAssignmentPlugin(t)
			p.BotUserID = "bot"
			var header string
			api.On("GetDirectChannel", mock.AnythingOfType("string"), "bot").Return(&model.Channel{Id: "dm"}, nil)
			api.On("CreatePost", mock.Anything).Return(func(post *model.Post) (*model.Post, *model.AppError) {
				header, _ = post.Props["message"].(string)
				return post, nil
			})
			sendAccepted(t, p.listManager)

			req := httptest.NewRequest(http.MethodPost, "/remove",
				strings.NewReader(`{"id":"`+listIDs(t, p.listManager, c.actor, c.list)[0]+`"}`))
			req.Header.Set("Mattermost-User-ID", c.actor)
			w := httptest.NewRecorder()
			p.handleRemove(w, req)

			require.Equal(t, http.StatusOK, w.Code, w.Body.String())
			assert.Equal(t, translate(localeEN, c.want, "name_"+c.actor), header)
		})
	}
}
