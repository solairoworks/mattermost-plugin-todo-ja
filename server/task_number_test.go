// Added in this fork: tests for the task IDs.

package main

import (
	"bytes"
	"encoding/gob"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

func issueNumber(t *testing.T, lm ListManager, userID, listID string, index int) int64 {
	t.Helper()
	issues, err := lm.GetIssueList(userID, listID)
	require.NoError(t, err)
	require.Greater(t, len(issues), index)
	return issues[index].Number
}

func TestTaskNumbers(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil)

	own, err := lm.AddIssue(assignee, "own", "", "", "", TaskMeta{})
	require.NoError(t, err)
	assert.EqualValues(t, 1, own.Number)

	id, number, err := lm.SendIssue(requester, assignee, "task", "", "", "", TaskMeta{})
	require.NoError(t, err)
	assert.EqualValues(t, 2, number)
	assert.Equal(t, number, issueNumber(t, lm, requester, OutListKey, 0), "both copies share the number")
	assert.Equal(t, number, issueNumber(t, lm, assignee, InListKey, 0))

	_, _, _, err = lm.AcceptIssue(assignee, id)
	require.NoError(t, err)
	edit, err := lm.EditIssue(assignee, id, "new title", "", nil)
	require.NoError(t, err)
	assert.Equal(t, number, edit.Number)
	assert.Equal(t, number, issueNumber(t, lm, requester, OutListKey, 0))

	completed, _, _, err := lm.CompleteIssue(assignee, id)
	require.NoError(t, err)
	assert.Equal(t, number, completed.Number)
	assert.Equal(t, number, getHistory(t, lm, assignee)[0].Number)
	assert.Equal(t, number, getHistory(t, lm, requester)[0].Number)

	_, err = lm.ReopenIssue(assignee, id)
	require.NoError(t, err)
	assert.Equal(t, number, issueNumber(t, lm, assignee, MyListKey, 1))
	assert.Equal(t, number, issueNumber(t, lm, requester, OutListKey, 0))
}

func TestTaskNumberOfOwnTodoSurvivesReopenAndReassignment(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil)
	issue, err := lm.AddIssue(requester, "own", "", "", "", TaskMeta{})
	require.NoError(t, err)

	_, _, _, err = lm.CompleteIssue(requester, issue.ID)
	require.NoError(t, err)
	_, err = lm.ReopenIssue(requester, issue.ID)
	require.NoError(t, err)
	assert.Equal(t, issue.Number, issueNumber(t, lm, requester, MyListKey, 0))

	_, _, _, _, err = lm.ChangeAssignment(issue.ID, requester, assignee)
	require.NoError(t, err)
	assert.Equal(t, issue.Number, issueNumber(t, lm, requester, OutListKey, 0))
	assert.Equal(t, issue.Number, issueNumber(t, lm, assignee, InListKey, 0))
}

func TestTodoWithoutNumberStaysWithoutOne(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil)
	store := NewListStore(api)
	require.NoError(t, store.SaveIssue(&Issue{ID: "old", Message: "old task"}))
	require.NoError(t, store.AddReference(requester, "old", MyListKey, "", ""))

	_, _, _, _, err := lm.ChangeAssignment("old", requester, assignee)
	require.NoError(t, err)
	assert.Zero(t, issueNumber(t, lm, requester, OutListKey, 0))
	assert.Zero(t, issueNumber(t, lm, assignee, InListKey, 0))
}

func TestAddIssueWorksWhenNumberingFails(t *testing.T) {
	api, kv := newMemoryKVAPI(t)
	kv[StoreIssueNumberKey] = []byte("broken")
	api.On("LogError", "cannot number the new todo", "err", mock.Anything).Return()
	lm := NewListManager(api, nil)

	issue, err := lm.AddIssue(assignee, "own", "", "", "", TaskMeta{})
	require.NoError(t, err)
	assert.Zero(t, issue.Number)
	assert.Len(t, listIDs(t, lm, assignee, MyListKey), 1)
}

func TestTaskIDInTexts(t *testing.T) {
	assert.Equal(t, "T-128", formatTaskID(128))
	assert.Equal(t, "", formatTaskID(0))

	msg := buildCardMessage(localeJA, "bob", &CardNotification{Todo: "task", Number: 128, Meta: TaskMeta{Rank: "A"}})
	assert.Contains(t, msg, "📌 T-128 [A] task")

	msg = buildCardMessage(localeEN, "bob", &CardNotification{
		CardType: CardTypeReminder,
		Tasks:    []CardTask{{Todo: "first", Number: 1}, {Todo: "old"}},
	})
	assert.Contains(t, msg, "📌 T-1 first")
	assert.Contains(t, msg, "📌 old")

	list := issuesListToString([]*ExtendedIssue{{Issue: Issue{Message: "task", Number: 7}}}, localeEN)
	assert.Contains(t, list, "* T-7 task\n")
}

func TestCardPropsCarryTaskNumber(t *testing.T) {
	props := cardProps(&CardNotification{
		CardType: CardTypeReminder,
		Number:   3,
		Tasks:    []CardTask{{Todo: "a", Number: 4}},
	})
	// Post props travel over the plugin RPC with gob.
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&model.Post{Props: props}))
	assert.EqualValues(t, 3, props["number"])
	assert.EqualValues(t, 4, props["tasks"].([]interface{})[0].(map[string]interface{})["number"])
	assert.NotContains(t, cardProps(&CardNotification{CardType: CardTypeRequest}), "number")
}
