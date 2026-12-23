package main

import (
	"fmt"

	"github.com/mattermost/mattermost/server/public/model"
)

// Issue represents a Todo issue
type Issue struct {
	ID               string `json:"id"`
	Message          string `json:"message"`
	PostPermalink    string `json:"postPermalink"`
	Description      string `json:"description,omitempty"`
	CreateAt         int64  `json:"create_at"`
	PostID           string `json:"post_id"`
	BotPostID        string `json:"bot_post_id,omitempty"`
	Accepted         bool   `json:"accepted,omitempty"`
	EditedByReceiver bool   `json:"edited_by_receiver,omitempty"`

	// AcceptAt is the time the receiver accepted the todo (added in this fork). It is 0 for todos
	// accepted before this field existed and for todos that were never accepted.
	AcceptAt int64 `json:"accept_at,omitempty"`
	// EditedBy is the username of the user who edited the todo last and EditedAt the time of that
	// edit (added in this fork). They are empty for todos edited before these fields existed.
	EditedBy string `json:"edited_by,omitempty"`
	EditedAt int64  `json:"edited_at,omitempty"`

	// NoticePostID is the card in the requester's DM that told them the assignee completed or
	// deleted this todo before it was reopened (added in this fork). Later cards about the todo
	// are replies in its thread. Only the assignee's copy has it.
	NoticePostID string `json:"notice_post_id,omitempty"`

	// Number is shown as the task ID, e.g. "T-128" (added in this fork). Both copies of a sent todo
	// have the same number. It is 0 for todos made before this field existed.
	Number int64 `json:"number,omitempty"`

	// TaskMeta holds the optional due date, due time and rank (added in this fork).
	TaskMeta
}

// ExtendedIssue extends the information on Issue to be used on the front-end
type ExtendedIssue struct {
	Issue
	ForeignUser     string `json:"user"`
	ForeignList     string `json:"list"`
	ForeignPosition int    `json:"position"`
}

// ListsIssue for all list issues
type ListsIssue struct {
	In  []*ExtendedIssue `json:"in"`
	My  []*ExtendedIssue `json:"my"`
	Out []*ExtendedIssue `json:"out"`
}

func newIssue(message, postPermalink, description, postID string, meta TaskMeta) *Issue {
	return &Issue{
		TaskMeta:      meta,
		ID:            model.NewId(),
		CreateAt:      model.GetMillis(),
		Message:       message,
		PostPermalink: postPermalink,
		Description:   description,
		PostID:        postID,
	}
}

func issuesListToString(issues []*ExtendedIssue, locale string) string {
	if len(issues) == 0 {
		return translate(locale, "issue.list.empty")
	}

	str := "\n\n"

	for _, issue := range issues {
		str += fmt.Sprintf("* %s%s\n  * (%s)\n", taskIDPrefix(issue.Number), issue.Message, formatIssueTime(locale, issue.CreateAt))
	}

	return str
}
