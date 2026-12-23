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

	// Number is shown as the task ID (added in this fork)
	Number int64 `json:"number,omitempty"`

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
	// DeclineReason is why the receiver declined the request. It is only set on declined todos
	// (added in this fork).
	DeclineReason string `json:"decline_reason,omitempty"`

	// Restore is kept on the entry of an assignee who closed a received todo, so that they can
	// reopen it (added in this fork). It is never sent to the webapp.
	Restore *RestoreInfo `json:"restore,omitempty"`
	// Restorable tells the webapp that the user can reopen the todo (added in this fork).
	Restorable bool `json:"restorable,omitempty"`
}

// RestoreInfo holds both copies of a received todo as they were when its assignee closed it.
type RestoreInfo struct {
	RequesterID  string `json:"requester_id"`
	Issue        *Issue `json:"issue"`
	ForeignIssue *Issue `json:"foreign_issue"`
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
	// TakeEntry removes the newest entry accepted by match from the history of userID and returns
	// it, or nil when there is none
	TakeEntry(userID string, retentionDays int, match func(*HistoryEntry) bool) (*HistoryEntry, error)
	// SetNoticePostID stores the requester's notice card on the entry of a received todo. issueID
	// is the ID of either copy of the todo.
	SetNoticePostID(userID, issueID, postID string, retentionDays int) error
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
		Number:        issue.Number,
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

	return h.update(userID, retentionDays, func(entries []*HistoryEntry) ([]*HistoryEntry, bool) {
		return append(entries, entry), true
	})
}

func (h *historyStore) TakeEntry(userID string, retentionDays int, match func(*HistoryEntry) bool) (*HistoryEntry, error) {
	if userID == "" || retentionDays <= 0 {
		return nil, nil
	}

	var taken *HistoryEntry
	err := h.update(userID, retentionDays, func(entries []*HistoryEntry) ([]*HistoryEntry, bool) {
		taken = nil
		for i := len(entries) - 1; i >= 0; i-- {
			if entries[i] != nil && match(entries[i]) {
				taken = entries[i]
				return append(entries[:i:i], entries[i+1:]...), true
			}
		}
		return entries, false
	})
	if err != nil {
		return nil, err
	}
	return taken, nil
}

func (h *historyStore) SetNoticePostID(userID, issueID, postID string, retentionDays int) error {
	if userID == "" || issueID == "" || postID == "" || retentionDays <= 0 {
		return nil
	}

	return h.update(userID, retentionDays, func(entries []*HistoryEntry) ([]*HistoryEntry, bool) {
		for i := len(entries) - 1; i >= 0; i-- {
			e := entries[i]
			if e == nil || e.Restore == nil || e.Restore.Issue == nil {
				continue
			}
			if e.ID == issueID || (e.Restore.ForeignIssue != nil && e.Restore.ForeignIssue.ID == issueID) {
				e.Restore.Issue.NoticePostID = postID
				return entries, true
			}
		}
		return entries, false
	})
}

// update applies change to the history of userID and saves it atomically. change returns false
// when there is nothing to save.
func (h *historyStore) update(userID string, retentionDays int, change func([]*HistoryEntry) ([]*HistoryEntry, bool)) error {
	for i := 0; i < StoreRetries; i++ {
		entries, original, err := h.load(userID)
		if err != nil {
			// Corrupted value: start over instead of blocking the history forever
			h.api.LogWarn("cannot parse todo history, resetting it", "user_id", userID, "err", err.Error())
			entries = []*HistoryEntry{}
		}

		entries, changed := change(entries)
		if !changed {
			return nil
		}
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
