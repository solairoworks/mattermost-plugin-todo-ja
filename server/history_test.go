package main

import (
	"bytes"
	"encoding/json"
	"sync"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

// newMemoryKVAPI returns a plugintest.API backed by an in-memory KV store.
func newMemoryKVAPI(t *testing.T) (*plugintest.API, map[string][]byte) {
	t.Helper()
	kv := map[string][]byte{}
	var mu sync.Mutex
	api := &plugintest.API{}

	compareAndSet := func(key string, oldValue, newValue []byte) bool {
		current, exists := kv[key]
		if oldValue == nil {
			if exists {
				return false
			}
		} else if !exists || !bytes.Equal(current, oldValue) {
			return false
		}
		if newValue == nil {
			delete(kv, key)
		} else {
			kv[key] = newValue
		}
		return true
	}

	api.On("KVGet", mock.AnythingOfType("string")).Return(
		func(key string) ([]byte, *model.AppError) {
			mu.Lock()
			defer mu.Unlock()
			return kv[key], nil
		})
	api.On("KVSet", mock.AnythingOfType("string"), mock.Anything).Return(
		func(key string, value []byte) *model.AppError {
			mu.Lock()
			defer mu.Unlock()
			kv[key] = value
			return nil
		})
	api.On("KVDelete", mock.AnythingOfType("string")).Return(
		func(key string) *model.AppError {
			mu.Lock()
			defer mu.Unlock()
			delete(kv, key)
			return nil
		})
	api.On("KVCompareAndSet", mock.AnythingOfType("string"), mock.Anything, mock.Anything).Return(
		func(key string, oldValue, newValue []byte) (bool, *model.AppError) {
			mu.Lock()
			defer mu.Unlock()
			return compareAndSet(key, oldValue, newValue), nil
		})
	api.On("KVSetWithOptions", mock.AnythingOfType("string"), mock.Anything, mock.Anything).Return(
		func(key string, value []byte, options model.PluginKVSetOptions) (bool, *model.AppError) {
			mu.Lock()
			defer mu.Unlock()
			if options.Atomic {
				return compareAndSet(key, options.OldValue, value), nil
			}
			kv[key] = value
			return true, nil
		})
	api.On("GetUser", mock.AnythingOfType("string")).Return(
		func(userID string) (*model.User, *model.AppError) {
			return &model.User{Id: userID, Username: "name_" + userID}, nil
		})
	api.On("LogError", mock.Anything, mock.Anything, mock.Anything, mock.Anything, mock.Anything, mock.Anything).Maybe()
	api.On("LogError", mock.Anything, mock.Anything, mock.Anything).Maybe()
	api.On("LogError", mock.Anything, mock.Anything).Maybe()
	api.On("LogWarn", mock.Anything, mock.Anything, mock.Anything, mock.Anything, mock.Anything).Maybe()

	return api, kv
}

func getHistory(t *testing.T, lm ListManager, userID string) []*HistoryEntry {
	t.Helper()
	resp, err := lm.GetHistory(userID)
	require.NoError(t, err)
	return resp.Entries
}

func TestPruneHistory(t *testing.T) {
	now := 100 * millisPerDay
	entries := []*HistoryEntry{
		{ID: "old", ClosedAt: now - 31*millisPerDay},
		{ID: "edge", ClosedAt: now - 30*millisPerDay},
		{ID: "new", ClosedAt: now - 1},
		nil,
	}

	pruned := pruneHistory(entries, 30, now)
	require.Len(t, pruned, 2)
	assert.Equal(t, "edge", pruned[0].ID)
	assert.Equal(t, "new", pruned[1].ID)

	assert.Empty(t, pruneHistory(entries, 0, now))

	many := make([]*HistoryEntry, MaxHistoryEntriesPerUser+5)
	for i := range many {
		many[i] = &HistoryEntry{ID: model.NewId(), ClosedAt: now}
	}
	capped := pruneHistory(many, 30, now)
	require.Len(t, capped, MaxHistoryEntriesPerUser)
	assert.Equal(t, many[5].ID, capped[0].ID)
}

func TestHistoryRetentionDaysConfig(t *testing.T) {
	cases := []struct {
		name    string
		json    string
		want    int
		invalid bool
	}{
		{name: "missing uses default", json: `{}`, want: DefaultHistoryRetentionDays},
		{name: "number", json: `{"history_retention_days": 7}`, want: 7},
		{name: "numeric string", json: `{"history_retention_days": "14"}`, want: 14},
		{name: "empty string uses default", json: `{"history_retention_days": ""}`, want: DefaultHistoryRetentionDays},
		{name: "zero disables", json: `{"history_retention_days": 0}`, want: 0},
		{name: "negative is invalid", json: `{"history_retention_days": -1}`, want: 0, invalid: true},
		{name: "too large is invalid", json: `{"history_retention_days": 5000}`, want: MaxHistoryRetentionDays, invalid: true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c := &configuration{}
			require.NoError(t, json.Unmarshal([]byte(tc.json), c))
			assert.Equal(t, tc.want, c.GetHistoryRetentionDays())
			if tc.invalid {
				assert.Error(t, c.IsValid())
			} else {
				assert.NoError(t, c.IsValid())
			}
		})
	}

	c := &configuration{}
	assert.Error(t, json.Unmarshal([]byte(`{"history_retention_days": "abc"}`), c))
}

func TestHistoryRecording(t *testing.T) {
	const sender = "sender"
	const receiver = "receiver"

	t.Run("complete own todo goes to my history", func(t *testing.T) {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		issue, err := lm.AddIssue(sender, "own", "", "desc", "", TaskMeta{})
		require.NoError(t, err)
		_, _, _, err = lm.CompleteIssue(sender, issue.ID)
		require.NoError(t, err)

		entries := getHistory(t, lm, sender)
		require.Len(t, entries, 1)
		assert.Equal(t, HistoryListMy, entries[0].List)
		assert.Equal(t, HistoryStatusCompleted, entries[0].Status)
		assert.Equal(t, "own", entries[0].Message)
		assert.Equal(t, "desc", entries[0].Description)
		assert.Equal(t, "name_"+sender, entries[0].Actor)
	})

	t.Run("delete own todo goes to deleted", func(t *testing.T) {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		issue, err := lm.AddIssue(sender, "own", "", "", "", TaskMeta{})
		require.NoError(t, err)
		_, _, _, _, err = lm.RemoveIssue(sender, issue.ID, "")
		require.NoError(t, err)

		entries := getHistory(t, lm, sender)
		require.Len(t, entries, 1)
		assert.Equal(t, HistoryListMy, entries[0].List)
		assert.Equal(t, HistoryStatusDeleted, entries[0].Status)
	})

	t.Run("receiver completing a sent todo is recorded for both users", func(t *testing.T) {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		receiverIssueID, _, err := lm.SendIssue(sender, receiver, "task", "", "", "", TaskMeta{})
		require.NoError(t, err)
		_, _, _, err = lm.AcceptIssue(receiver, receiverIssueID)
		require.NoError(t, err)
		_, _, _, err = lm.CompleteIssue(receiver, receiverIssueID)
		require.NoError(t, err)

		recv := getHistory(t, lm, receiver)
		require.Len(t, recv, 1)
		assert.Equal(t, HistoryListIn, recv[0].List)
		assert.Equal(t, HistoryStatusCompleted, recv[0].Status)
		assert.Equal(t, "name_"+sender, recv[0].User)
		assert.Equal(t, receiverIssueID, recv[0].ID)
		assert.True(t, recv[0].Accepted)

		sent := getHistory(t, lm, sender)
		require.Len(t, sent, 1)
		assert.Equal(t, HistoryListOut, sent[0].List)
		assert.Equal(t, HistoryStatusCompleted, sent[0].Status)
		assert.Equal(t, "name_"+receiver, sent[0].User)
		assert.Equal(t, "name_"+receiver, sent[0].Actor)
	})

	t.Run("receiver removing a sent todo is a decline for both users", func(t *testing.T) {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		receiverIssueID, _, err := lm.SendIssue(sender, receiver, "task", "", "", "", TaskMeta{})
		require.NoError(t, err)
		_, _, _, _, err = lm.RemoveIssue(receiver, receiverIssueID, "")
		require.NoError(t, err)

		recv := getHistory(t, lm, receiver)
		require.Len(t, recv, 1)
		assert.Equal(t, HistoryListIn, recv[0].List)
		assert.Equal(t, HistoryStatusDeclined, recv[0].Status)

		sent := getHistory(t, lm, sender)
		require.Len(t, sent, 1)
		assert.Equal(t, HistoryListOut, sent[0].List)
		assert.Equal(t, HistoryStatusDeclined, sent[0].Status)
	})

	t.Run("sender deleting a sent todo is a deletion for both users", func(t *testing.T) {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		_, _, err := lm.SendIssue(sender, receiver, "task", "", "", "", TaskMeta{})
		require.NoError(t, err)
		out, err := lm.GetIssueList(sender, OutListKey)
		require.NoError(t, err)
		require.Len(t, out, 1)

		_, _, _, _, err = lm.RemoveIssue(sender, out[0].ID, "")
		require.NoError(t, err)

		sent := getHistory(t, lm, sender)
		require.Len(t, sent, 1)
		assert.Equal(t, HistoryListOut, sent[0].List)
		assert.Equal(t, HistoryStatusDeleted, sent[0].Status)

		recv := getHistory(t, lm, receiver)
		require.Len(t, recv, 1)
		assert.Equal(t, HistoryListIn, recv[0].List)
		assert.Equal(t, HistoryStatusDeleted, recv[0].Status)
	})

	t.Run("pop is recorded as completed", func(t *testing.T) {
		api, _ := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		_, err := lm.AddIssue(sender, "first", "", "", "", TaskMeta{})
		require.NoError(t, err)
		_, _, err = lm.PopIssue(sender)
		require.NoError(t, err)

		entries := getHistory(t, lm, sender)
		require.Len(t, entries, 1)
		assert.Equal(t, HistoryStatusCompleted, entries[0].Status)
		assert.Equal(t, "first", entries[0].Message)
	})

	t.Run("history is disabled when retention is zero", func(t *testing.T) {
		api, kv := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 0 })

		issue, err := lm.AddIssue(sender, "own", "", "", "", TaskMeta{})
		require.NoError(t, err)
		_, _, _, err = lm.CompleteIssue(sender, issue.ID)
		require.NoError(t, err)

		resp, err := lm.GetHistory(sender)
		require.NoError(t, err)
		assert.Equal(t, 0, resp.RetentionDays)
		assert.Empty(t, resp.Entries)
		assert.NotContains(t, kv, historyKey(sender))
	})

	t.Run("entries are returned newest first and expired ones are hidden", func(t *testing.T) {
		api, kv := newMemoryKVAPI(t)
		lm := NewListManager(api, func() int { return 30 })

		now := model.GetMillis()
		stored := []*HistoryEntry{
			{ID: "expired", ClosedAt: now - 40*millisPerDay},
			{ID: "older", ClosedAt: now - 2*millisPerDay},
			{ID: "newer", ClosedAt: now - 1*millisPerDay},
		}
		data, err := json.Marshal(stored)
		require.NoError(t, err)
		kv[historyKey(sender)] = data

		entries := getHistory(t, lm, sender)
		require.Len(t, entries, 2)
		assert.Equal(t, "newer", entries[0].ID)
		assert.Equal(t, "older", entries[1].ID)
	})
}
