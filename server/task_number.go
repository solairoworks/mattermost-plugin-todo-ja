// Added in this fork: the numbers shown as task IDs ("T-128"), which tell apart todos that share a
// title and a description. One counter serves the whole server. The requester's and the assignee's
// copy of a todo share a number; their internal IDs stay different. Todos made before this have none.

package main

import (
	"fmt"
	"strconv"

	"github.com/pkg/errors"
)

const (
	// StoreIssueNumberKey is the key of the last number given to a todo
	StoreIssueNumberKey = "issue_number"
	// issueNumberRetries is higher than StoreRetries: every new todo on the server uses this key
	issueNumberRetries = 20
)

// formatTaskID returns the task ID of a number, or "" for a todo without one.
func formatTaskID(number int64) string {
	if number <= 0 {
		return ""
	}
	return fmt.Sprintf("T-%d", number)
}

// taskIDPrefix is the task ID put before a title, e.g. "T-128 ".
func taskIDPrefix(number int64) string {
	if number <= 0 {
		return ""
	}
	return formatTaskID(number) + " "
}

func (l *listStore) NextIssueNumber() (int64, error) {
	for i := 0; i < issueNumberRetries; i++ {
		original, appErr := l.api.KVGet(StoreIssueNumberKey)
		if appErr != nil {
			return 0, errors.New(appErr.Error())
		}

		last := int64(0)
		if original != nil {
			var err error
			if last, err = strconv.ParseInt(string(original), 10, 64); err != nil {
				return 0, errors.Wrap(err, "unable to read the last task number")
			}
		}

		next := last + 1
		ok, appErr := l.api.KVCompareAndSet(StoreIssueNumberKey, original, []byte(strconv.FormatInt(next, 10)))
		if appErr != nil {
			return 0, errors.New(appErr.Error())
		}
		if ok {
			return next, nil
		}
	}

	return 0, errors.New("unable to allocate a task number")
}

// nextNumber returns the number for a new todo. A todo without a number still works, so a failure
// is only logged and never blocks adding the todo.
func (l *listManager) nextNumber() int64 {
	number, err := l.store.NextIssueNumber()
	if err != nil {
		l.api.LogError("cannot number the new todo", "err", err.Error())
		return 0
	}
	return number
}
