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
		str += fmt.Sprintf("* %s\n  * (%s)\n", issue.Message, formatIssueTime(locale, issue.CreateAt))
	}

	return str
}
