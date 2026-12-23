// Added in this fork: reopening a todo from the history (undoing a completion or a deletion after
// the fact), and the cards that tell the requester about it.

package main

import (
	"encoding/json"
	"io"
	"net/http"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/pkg/errors"
)

// errNotRestorable means the todo is not in the user's history (any more) or cannot be reopened.
var errNotRestorable = errors.New("the todo cannot be reopened")

// ReopenResult describes a reopened todo.
type ReopenResult struct {
	// Issue is the user's copy of the todo
	Issue *Issue
	// RequesterID is the user who asked for the todo, empty for the user's own todo
	RequesterID string
	// Status is how the todo had been closed: completed or deleted
	Status string
}

// isRestorable reports whether the owner of the history entry can reopen the todo: their own todo,
// or an accepted received todo that they completed or deleted themselves. Todos sent to someone
// else and declined requests cannot be reopened.
func isRestorable(e *HistoryEntry) bool {
	if e == nil || (e.Status != HistoryStatusCompleted && e.Status != HistoryStatusDeleted) {
		return false
	}
	if r := e.Restore; r != nil {
		return r.RequesterID != "" && r.Issue != nil && r.ForeignIssue != nil
	}
	return e.List == HistoryListMy && e.User == ""
}

// issueFromHistory rebuilds a todo of one's own list from its history entry.
func issueFromHistory(e *HistoryEntry) *Issue {
	return &Issue{
		ID:            e.ID,
		Message:       e.Message,
		Description:   e.Description,
		PostPermalink: e.PostPermalink,
		PostID:        e.PostID,
		CreateAt:      e.CreateAt,
		EditedBy:      e.EditedBy,
		EditedAt:      e.EditedAt,
		TaskMeta:      e.TaskMeta,
		Number:        e.Number,
	}
}

func (l *listManager) ReopenIssue(userID, issueID string) (*ReopenResult, error) {
	days := l.retentionDays()
	if days <= 0 {
		return nil, errNotRestorable
	}

	// Taking the entry first makes sure that a todo is reopened only once.
	entry, err := l.history.TakeEntry(userID, days, func(e *HistoryEntry) bool {
		return e.ID == issueID && isRestorable(e)
	})
	if err != nil {
		return nil, err
	}
	if entry == nil {
		return nil, errNotRestorable
	}

	result, err := l.restoreEntry(userID, entry)
	if err != nil {
		if addErr := l.history.AddEntry(userID, entry, days); addErr != nil {
			l.api.LogError("cannot put todo history back", "user_id", userID, "err", addErr.Error())
		}
		return nil, err
	}

	if result.RequesterID != "" {
		foreignID := entry.Restore.ForeignIssue.ID
		if _, takeErr := l.history.TakeEntry(result.RequesterID, days, func(e *HistoryEntry) bool {
			return e.ID == foreignID
		}); takeErr != nil {
			l.api.LogError("cannot remove the requester's todo history", "user_id", result.RequesterID, "err", takeErr.Error())
		}
	}

	return result, nil
}

// restoreEntry saves the todo of a history entry again and puts it back into the lists.
func (l *listManager) restoreEntry(userID string, entry *HistoryEntry) (*ReopenResult, error) {
	type reference struct{ userID, issueID, list, foreignUserID, foreignIssueID string }

	var issues []*Issue
	var references []reference
	result := &ReopenResult{Status: entry.Status}

	if r := entry.Restore; r != nil {
		own, foreign := r.Issue, r.ForeignIssue
		result.Issue, result.RequesterID = own, r.RequesterID
		issues = []*Issue{own, foreign}
		references = []reference{
			{r.RequesterID, foreign.ID, OutListKey, userID, own.ID},
			// An accepted todo is both in the received list and in the user's own list.
			{userID, own.ID, InListKey, r.RequesterID, foreign.ID},
			{userID, own.ID, MyListKey, r.RequesterID, foreign.ID},
		}
	} else {
		result.Issue = issueFromHistory(entry)
		issues = []*Issue{result.Issue}
		references = []reference{{userID, result.Issue.ID, MyListKey, "", ""}}
	}

	rollback := func(added int) {
		for _, ref := range references[:added] {
			if err := l.store.RemoveReference(ref.userID, ref.issueID, ref.list); err != nil {
				l.api.LogError("cannot rollback todo list after reopen error", "err", err.Error())
			}
		}
		for _, issue := range issues {
			if err := l.store.RemoveIssue(issue.ID); err != nil {
				l.api.LogError("cannot rollback todo after reopen error", "err", err.Error())
			}
		}
	}

	for _, issue := range issues {
		if err := l.store.SaveIssue(issue); err != nil {
			rollback(0)
			return nil, err
		}
	}
	for i, ref := range references {
		if err := l.store.AddReference(ref.userID, ref.issueID, ref.list, ref.foreignUserID, ref.foreignIssueID); err != nil {
			rollback(i)
			return nil, err
		}
	}

	return result, nil
}

func (l *listManager) SetIssueNoticePostID(issueID, postID string) error {
	if issueID == "" || postID == "" {
		return nil
	}
	issue, err := l.store.GetIssue(issueID)
	if err != nil {
		return err
	}
	issue.NoticePostID = postID
	return l.store.SaveIssue(issue)
}

func (l *listManager) RecordNoticePost(userID, issueID, postID string) {
	days := l.retentionDays()
	if days <= 0 {
		return
	}
	if err := l.history.SetNoticePostID(userID, issueID, postID, days); err != nil {
		l.api.LogError("cannot record the notice of a closed todo", "user_id", userID, "err", err.Error())
	}
}

// postRequesterNotice sends the requester a card about a todo that its assignee closed or
// reopened. When rootID is an earlier card in the requester's DM, the card is a reply in its thread
// that mentions the requester; otherwise it is a new DM. It returns the ID of the card that later
// cards about the todo should reply to.
func (p *Plugin) postRequesterNotice(requesterID, rootID string, card *CardNotification) string {
	if p.replyBotCardDM(requesterID, rootID, card) {
		return rootID
	}
	post := p.PostBotCardDM(requesterID, card)
	if post == nil {
		return ""
	}
	return post.Id
}

// replyBotCardDM replies to a card the Todo bot sent to userID. It reports false when there is no
// such card or the reply cannot be posted.
func (p *Plugin) replyBotCardDM(userID, rootID string, card *CardNotification) bool {
	if p.trustedBotPostID(rootID, userID) == "" {
		return false
	}
	root, appErr := p.API.GetPost(rootID)
	if appErr != nil || root == nil {
		return false
	}

	locale, viewer := p.getUserLocaleAndName(userID)
	reply := *card
	reply.IssueID = ""
	if viewer != "" {
		// A reply in a thread does not notify the reader for sure, a mention does.
		reply.HeaderMessage = translate(locale, "card.mention", viewer, card.HeaderMessage)
	}
	_, appErr = p.API.CreatePost(&model.Post{
		UserId:    p.BotUserID,
		ChannelId: root.ChannelId,
		RootId:    root.Id,
		Message:   buildCardMessage(locale, viewer, &reply),
		Type:      "custom_todo",
		Props:     cardProps(&reply),
	})
	if appErr != nil {
		p.API.LogWarn("Unable to reply to the bot card", "post_id", rootID, "err", appErr.Error())
		return false
	}
	return true
}

// ReopenAPIRequest is the body of POST /reopen.
type ReopenAPIRequest struct {
	ID string `json:"id"`
}

// GetReopenIssuePayloadFromJSON reads the body of POST /reopen.
func GetReopenIssuePayloadFromJSON(data io.Reader) (*ReopenAPIRequest, error) {
	body := &ReopenAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}
	return body, nil
}

func (p *Plugin) handleReopen(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	executorLocale := p.getUserLocale(userID)

	req, err := GetReopenIssuePayloadFromJSON(r.Body)
	if err != nil || req == nil || req.ID == "" {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to get reopen request payload", errors.New("id is required"))
		return
	}

	result, err := p.listManager.ReopenIssue(userID, req.ID)
	if errors.Is(err, errNotRestorable) {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to reopen todo", err)
		return
	}
	if err != nil {
		p.API.LogError("Unable to reopen todo", "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, "Unable to reopen todo", err)
		return
	}

	p.sendRefreshEvent(userID, []string{MyListKey, InListKey})
	p.notifyReopened(userID, executorLocale, result)
}

// notifyReopened tells the thread of the post the todo was made from, and the requester, that the
// todo is open again.
func (p *Plugin) notifyReopened(userID, executorLocale string, result *ReopenResult) {
	issue := result.Issue
	threadKey, dmKey := "thread.reopened_todo", "dm.reopened_todo_card"
	if result.Status == HistoryStatusDeleted {
		threadKey, dmKey = "thread.restored_todo", "dm.restored_todo_card"
	}

	userName := p.listManager.GetUserName(userID)
	requester, assignee := p.requestRelation(userID, result.RequesterID, false)
	card := CardNotification{
		CardType:      CardTypeReopened,
		HeaderMessage: translate(executorLocale, threadKey, userName),
		Todo:          issue.Message,
		Description:   issue.Description,
		PostPermalink: issue.PostPermalink,
		Meta:          issue.TaskMeta,
		Number:        issue.Number,
		ActorName:     userName,
		Requester:     requester,
		Assignee:      assignee,
	}
	p.postReplyIfNeeded(issue.PostID, executorLocale, &card)

	if result.RequesterID == "" {
		return
	}

	// The request card in the assignee's DM shows the todo as in progress again.
	p.updateBotPostResponseStatus(issue.BotPostID, statusAccepted)
	p.sendRefreshEvent(result.RequesterID, []string{OutListKey})

	card.HeaderMessage = p.localizeForUser(result.RequesterID, dmKey, userName)
	noticeID := p.postRequesterNotice(result.RequesterID, issue.NoticePostID, &card)
	if noticeID != issue.NoticePostID {
		if err := p.listManager.SetIssueNoticePostID(issue.ID, noticeID); err != nil {
			p.API.LogError("cannot store the notice of a reopened todo", "err", err.Error())
		}
	}
}
