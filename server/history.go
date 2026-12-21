package main

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin"
	"github.com/pkg/errors"
)

const (
	// StoreHistoryKey is the key prefix used to store the history of closed todos per user
	StoreHistoryKey = "history"

	// HistoryStatusCompleted marks a todo that was completed
	HistoryStatusCompleted = "completed"
	// HistoryStatusDeleted marks a todo that was deleted
	HistoryStatusDeleted = "deleted"
	// HistoryStatusDeclined marks a todo that was declined by its receiver
	HistoryStatusDeclined = "declined"

	// HistoryListMy marks an entry that belonged to the user's own list
	HistoryListMy = "my"
	// HistoryListIn marks an entry that was received from another user
	HistoryListIn = "in"
	// HistoryListOut marks an entry that was sent to another user
	HistoryListOut = "out"

	// DefaultHistoryRetentionDays is used when the setting has never been saved
	DefaultHistoryRetentionDays = 30
	// MaxHistoryRetentionDays is the upper bound accepted for the retention setting
	MaxHistoryRetentionDays = 3650
	// MaxHistoryEntriesPerUser caps the number of entries kept per user to bound the KV value size
	MaxHistoryEntriesPerUser = 1000

	millisPerDay = int64(24 * 60 * 60 * 1000)
)

// HistoryEntry is a snapshot of a todo at the moment it was completed or deleted
type HistoryEntry struct {
	ID            string `json:"id"`
	Message       string `json:"message"`
	Description   string `json:"description,omitempty"`
	PostPermalink string `json:"postPermalink,omitempty"`
	PostID        string `json:"post_id,omitempty"`
	CreateAt      int64  `json:"create_at"`
	Accepted      bool   `json:"accepted,omitempty"`

	// AcceptAt, EditedBy and EditedAt are copied from the todo (added in this fork)
	AcceptAt int64  `json:"accept_at,omitempty"`
	EditedBy string `json:"edited_by,omitempty"`
	EditedAt int64  `json:"edited_at,omitempty"`

	// TaskMeta holds the due date, due time and rank of the todo (added in this fork)
	TaskMeta

	// List is the list the todo belonged to from the user's point of view: my, in or out
	List string `json:"list"`
	// Status is completed, deleted or declined
	Status string `json:"status"`
	// User is the username of the other party for sent / received todos
	User string `json:"user,omitempty"`
	// Actor is the username of the user who completed or deleted the todo
	Actor string `json:"actor,omitempty"`
	// ClosedAt is the time the todo was completed or deleted
	ClosedAt int64 `json:"closed_at"`
}

// HistoryResponse is the payload returned by the history endpoint
type HistoryResponse struct {
	RetentionDays int             `json:"retention_days"`
	Entries       []*HistoryEntry `json:"entries"`
}

// HistoryStore represents the KVStore operations for the todo history
type HistoryStore interface {
	// AddEntry appends entry to the history of userID, pruning entries older than the retention period
	AddEntry(userID string, entry *HistoryEntry, retentionDays int) error
	// GetEntries returns the history entries of userID within the retention period, newest first
	GetEntries(userID string, retentionDays int) ([]*HistoryEntry, error)
}

func historyKey(userID string) string {
	return fmt.Sprintf("%s_%s", StoreHistoryKey, userID)
}

type historyStore struct {
	api plugin.API
}

// NewHistoryStore creates a new HistoryStore
func NewHistoryStore(api plugin.API) HistoryStore {
	return &historyStore{api: api}
}

func newHistoryEntry(issue *Issue, list, status, user, actor string) *HistoryEntry {
	return &HistoryEntry{
		ID:            issue.ID,
		Message:       issue.Message,
		Description:   issue.Description,
		PostPermalink: issue.PostPermalink,
		PostID:        issue.PostID,
		CreateAt:      issue.CreateAt,
		Accepted:      issue.Accepted,
		AcceptAt:      issue.AcceptAt,
		EditedBy:      issue.EditedBy,
		EditedAt:      issue.EditedAt,
		TaskMeta:      issue.TaskMeta,
		List:          list,
		Status:        status,
		User:          user,
		Actor:         actor,
		ClosedAt:      model.GetMillis(),
	}
}

// pruneHistory removes entries older than the retention period and caps the number of entries.
// The input is expected to be in insertion order (oldest first).
func pruneHistory(entries []*HistoryEntry, retentionDays int, now int64) []*HistoryEntry {
	if retentionDays <= 0 {
		return []*HistoryEntry{}
	}

	threshold := now - int64(retentionDays)*millisPerDay
	pruned := make([]*HistoryEntry, 0, len(entries))
	for _, e := range entries {
		if e == nil || e.ClosedAt < threshold {
			continue
		}
		pruned = append(pruned, e)
	}

	if len(pruned) > MaxHistoryEntriesPerUser {
		pruned = pruned[len(pruned)-MaxHistoryEntriesPerUser:]
	}

	return pruned
}

func (h *historyStore) load(userID string) ([]*HistoryEntry, []byte, error) {
	data, appErr := h.api.KVGet(historyKey(userID))
	if appErr != nil {
		return nil, nil, errors.New(appErr.Error())
	}
	if data == nil {
		return []*HistoryEntry{}, nil, nil
	}

	var entries []*HistoryEntry
	if err := json.Unmarshal(data, &entries); err != nil {
		return nil, data, err
	}
	return entries, data, nil
}

func (h *historyStore) AddEntry(userID string, entry *HistoryEntry, retentionDays int) error {
	if userID == "" || entry == nil || retentionDays <= 0 {
		return nil
	}

	for i := 0; i < StoreRetries; i++ {
		entries, original, err := h.load(userID)
		if err != nil {
			// Corrupted value: start over instead of blocking the history forever
			h.api.LogWarn("cannot parse todo history, resetting it", "user_id", userID, "err", err.Error())
			entries = []*HistoryEntry{}
		}

		entries = append(entries, entry)
		entries = pruneHistory(entries, retentionDays, model.GetMillis())

		value, err := json.Marshal(entries)
		if err != nil {
			return err
		}

		// The whole key expires once the newest entry is older than the retention period,
		// so idle users do not keep stale history in the KV store.
		ok, appErr := h.api.KVSetWithOptions(historyKey(userID), value, model.PluginKVSetOptions{
			Atomic:          true,
			OldValue:        original,
			ExpireInSeconds: int64(retentionDays) * 24 * 60 * 60,
		})
		if appErr != nil {
			return errors.New(appErr.Error())
		}
		if ok {
			return nil
		}
	}

	return errors.New("unable to store todo history")
}

func (h *historyStore) GetEntries(userID string, retentionDays int) ([]*HistoryEntry, error) {
	entries, _, err := h.load(userID)
	if err != nil {
		return nil, err
	}

	entries = pruneHistory(entries, retentionDays, model.GetMillis())

	sort.SliceStable(entries, func(i, j int) bool {
		return entries[i].ClosedAt > entries[j].ClosedAt
	})

	return entries, nil
}
