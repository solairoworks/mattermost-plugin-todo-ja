// Added in this fork: tests for the cleanup of the other party's copy and for removing accepted todos.

package main

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func refIDs(t *testing.T, lm *listManager, userID, listID string) []string {
	t.Helper()
	irs, err := lm.store.GetList(userID, listID)
	require.NoError(t, err)
	ids := []string{}
	for _, ir := range irs {
		ids = append(ids, ir.IssueID)
	}
	return ids
}

func TestCompleteBySenderCleansReceiverLists(t *testing.T) {
	for _, accepted := range []bool{false, true} {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, nil).(*listManager)

		receiverIssueID, _, err := lm.SendIssue("alice", "bob", "msg", "", "", "", TaskMeta{})
		require.NoError(t, err)
		if accepted {
			_, _, _, err = lm.AcceptIssue("bob", receiverIssueID)
			require.NoError(t, err)
		}

		out := refIDs(t, lm, "alice", OutListKey)
		require.Len(t, out, 1)
		_, _, _, err = lm.CompleteIssue("alice", out[0])
		require.NoError(t, err)

		assert.Empty(t, refIDs(t, lm, "bob", InListKey), "accepted=%v", accepted)
		assert.Empty(t, refIDs(t, lm, "bob", MyListKey), "accepted=%v", accepted)
	}
}

func TestRemoveAcceptedTodoIsDeletionNotDecline(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil).(*listManager)

	receiverIssueID, _, err := lm.SendIssue("alice", "bob", "msg", "", "", "", TaskMeta{})
	require.NoError(t, err)
	_, _, _, err = lm.AcceptIssue("bob", receiverIssueID)
	require.NoError(t, err)

	_, _, _, _, err = lm.RemoveIssue("bob", receiverIssueID, "")
	require.NoError(t, err)

	for _, user := range []string{"alice", "bob"} {
		entries := getHistory(t, lm, user)
		require.Len(t, entries, 1)
		assert.Equal(t, HistoryStatusDeleted, entries[0].Status, user)
	}
}

func TestRemoveUnacceptedTodoIsDecline(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil).(*listManager)

	receiverIssueID, _, err := lm.SendIssue("alice", "bob", "msg", "", "", "", TaskMeta{})
	require.NoError(t, err)
	_, _, _, _, err = lm.RemoveIssue("bob", receiverIssueID, "")
	require.NoError(t, err)

	entries := getHistory(t, lm, "bob")
	require.Len(t, entries, 1)
	assert.Equal(t, HistoryStatusDeclined, entries[0].Status)
}

func TestChangeAssignmentReturnsOldBotPostID(t *testing.T) {
	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, nil).(*listManager)

	receiverIssueID, _, err := lm.SendIssue("alice", "bob", "msg", "", "", "", TaskMeta{})
	require.NoError(t, err)
	require.NoError(t, lm.SetIssueBotPostID(receiverIssueID, "post1"))

	out := refIDs(t, lm, "alice", OutListKey)
	_, oldOwner, _, oldBotPostID, err := lm.ChangeAssignment(out[0], "alice", "carol")
	require.NoError(t, err)
	assert.Equal(t, "bob", oldOwner)
	assert.Equal(t, "post1", oldBotPostID)
}
