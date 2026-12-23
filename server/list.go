package main

import (
	"fmt"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin"
	"github.com/pkg/errors"
)

const (
	// MyListKey is the key used to store the list of the owned todos
	MyListKey = ""
	// InListKey is the key used to store the list of received todos
	InListKey = "_in"
	// OutListKey is the key used to store the list of sent todos
	OutListKey = "_out"
)

// ListStore represents the KVStore operations for lists
type ListStore interface {
	// NextIssueNumber returns the number for a new todo, shown as its task ID
	NextIssueNumber() (int64, error)

	// Issue related function
	SaveIssue(issue *Issue) error
	GetIssue(issueID string) (*Issue, error)
	RemoveIssue(issueID string) error
	GetAndRemoveIssue(issueID string) (*Issue, error)

	// Issue References related functions

	// AddReference creates a new IssueRef with the issueID, foreignUSerID and foreignIssueID, and stores it
	// on the listID for userID.
	AddReference(userID, issueID, listID, foreignUserID, foreignIssueID string) error
	// RemoveReference removes the IssueRef for issueID in listID for userID
	RemoveReference(userID, issueID, listID string) error
	// PopReference removes the first IssueRef in listID for userID and returns it
	PopReference(userID, listID string) (*IssueRef, error)
	// BumpReference moves the Issue reference for issueID in listID for userID to the beginning of the list
	BumpReference(userID, issueID, listID string) error
	// GetIssueReference gets the IssueRef and position of the issue issueID on user userID's list listID
	GetIssueReference(userID, issueID, listID string) (*IssueRef, int, error)
	// GetIssueListAndReference gets the issue list, IssueRef and position for user userID
	GetIssueListAndReference(userID, issueID string) (string, *IssueRef, int)
	// GetList returns the list of IssueRef in listID for userID
	GetList(userID, listID string) ([]*IssueRef, error)
}

type listManager struct {
	store         ListStore
	history       HistoryStore
	api           plugin.API
	retentionDays func() int
}

// NewListManager creates a new listManager. retentionDays returns the current history retention
// period in days; a nil function means the default retention period.
func NewListManager(api plugin.API, retentionDays func() int) ListManager {
	if retentionDays == nil {
		retentionDays = func() int { return DefaultHistoryRetentionDays }
	}
	return &listManager{
		store:         NewListStore(api),
		history:       NewHistoryStore(api),
		api:           api,
		retentionDays: retentionDays,
	}
}

// historyListFor returns the history list category of an issue for its owner
func historyListFor(issueList string, ir *IssueRef) string {
	if ir == nil || ir.ForeignUserID == "" {
		return HistoryListMy
	}
	if issueList == OutListKey {
		return HistoryListOut
	}
	return HistoryListIn
}

// oppositeHistoryList returns the history list category of the other party of a sent / received todo
func oppositeHistoryList(list string) string {
	switch list {
	case HistoryListOut:
		return HistoryListIn
	case HistoryListIn:
		return HistoryListOut
	default:
		return HistoryListMy
	}
}

// recordHistory stores a snapshot of issue in the history of userID. Errors are only logged so that
// history problems never block the todo operation itself.
func (l *listManager) recordHistory(userID string, issue *Issue, list, status, otherUserID, actorID string, restore *RestoreInfo, declineReason string) {
	if userID == "" || issue == nil {
		return
	}
	days := l.retentionDays()
	if days <= 0 {
		return
	}

	otherName := ""
	if otherUserID != "" {
		otherName = l.GetUserName(otherUserID)
	}
	actorName := ""
	if actorID != "" {
		actorName = l.GetUserName(actorID)
	}

	entry := newHistoryEntry(issue, list, status, otherName, actorName)
	entry.Restore = restore
	entry.DeclineReason = declineReason
	if err := l.history.AddEntry(userID, entry, days); err != nil {
		l.api.LogError("cannot record todo history", "user_id", userID, "err", err.Error())
	}
}

// recordHistoryForBoth records the closing of a todo for the user and, if any, the other party
func (l *listManager) recordHistoryForBoth(userID string, ownIssue *Issue, ownList string, ir *IssueRef, foreignIssue *Issue, status, declineReason string) {
	foreignUserID := ""
	if ir != nil {
		foreignUserID = ir.ForeignUserID
	}
	// Only an assignee who closed an accepted todo can reopen it, which takes both copies.
	var restore *RestoreInfo
	if ownList == HistoryListIn && status != HistoryStatusDeclined && foreignUserID != "" &&
		ownIssue != nil && ownIssue.Accepted && foreignIssue != nil {
		restore = &RestoreInfo{RequesterID: foreignUserID, Issue: ownIssue, ForeignIssue: foreignIssue}
	}
	if ownIssue == nil {
		ownIssue = foreignIssue
	}
	l.recordHistory(userID, ownIssue, ownList, status, foreignUserID, userID, restore, declineReason)

	if foreignUserID == "" {
		return
	}
	if foreignIssue == nil {
		foreignIssue = ownIssue
	}
	l.recordHistory(foreignUserID, foreignIssue, oppositeHistoryList(ownList), status, userID, userID, nil, declineReason)
}

func (l *listManager) GetHistory(userID string) (*HistoryResponse, error) {
	days := l.retentionDays()
	resp := &HistoryResponse{
		RetentionDays: days,
		Entries:       []*HistoryEntry{},
	}
	if days <= 0 {
		return resp, nil
	}

	entries, err := l.history.GetEntries(userID, days)
	if err != nil {
		return nil, err
	}
	for _, e := range entries {
		e.Restorable = isRestorable(e)
		e.Restore = nil
	}
	resp.Entries = entries
	return resp, nil
}

func (l *listManager) AddIssue(userID, message, postPermalink, description, postID string, meta TaskMeta) (*Issue, error) {
	issue := newIssue(message, postPermalink, description, postID, meta)
	issue.Number = l.nextNumber()

	if err := l.store.SaveIssue(issue); err != nil {
		return nil, err
	}

	if err := l.store.AddReference(userID, issue.ID, MyListKey, "", ""); err != nil {
		if rollbackError := l.store.RemoveIssue(issue.ID); rollbackError != nil {
			l.api.LogError("cannot rollback issue after add error, Err=", err.Error())
		}
		return nil, err
	}

	return issue, nil
}

func (l *listManager) SendIssue(senderID, receiverID, message, postPermalink, description, postID string, meta TaskMeta) (string, int64, error) {
	senderIssue := newIssue(message, postPermalink, description, postID, meta)
	// Both copies of a sent todo show the same task ID.
	senderIssue.Number = l.nextNumber()
	if err := l.store.SaveIssue(senderIssue); err != nil {
		return "", 0, err
	}

	receiverIssue := newIssue(message, postPermalink, description, postID, meta)
	receiverIssue.Number = senderIssue.Number
	if err := l.store.SaveIssue(receiverIssue); err != nil {
		if rollbackError := l.store.RemoveIssue(senderIssue.ID); rollbackError != nil {
			l.api.LogError("cannot rollback sender issue after send error, Err=", err.Error())
		}
		return "", 0, err
	}

	if err := l.store.AddReference(senderID, senderIssue.ID, OutListKey, receiverID, receiverIssue.ID); err != nil {
		if rollbackError := l.store.RemoveIssue(senderIssue.ID); rollbackError != nil {
			l.api.LogError("cannot rollback sender issue after send error, Err=", err.Error())
		}
		if rollbackError := l.store.RemoveIssue(receiverIssue.ID); rollbackError != nil {
			l.api.LogError("cannot rollback receiver issue after send error, Err=", err.Error())
		}
		return "", 0, err
	}

	if err := l.store.AddReference(receiverID, receiverIssue.ID, InListKey, senderID, senderIssue.ID); err != nil {
		if rollbackError := l.store.RemoveIssue(senderIssue.ID); rollbackError != nil {
			l.api.LogError("cannot rollback sender issue after send error, Err=", err.Error())
		}
		if rollbackError := l.store.RemoveIssue(receiverIssue.ID); rollbackError != nil {
			l.api.LogError("cannot rollback receiver issue after send error ,Err=", err.Error())
		}
		if rollbackError := l.store.RemoveReference(senderID, senderIssue.ID, OutListKey); rollbackError != nil {
			l.api.LogError("cannot rollback sender list after send error, Err=", err.Error())
		}
		return "", 0, err
	}

	return receiverIssue.ID, receiverIssue.Number, nil
}

func (l *listManager) SetIssueBotPostID(issueID, botPostID string) error {
	if issueID == "" || botPostID == "" {
		return nil
	}
	issue, err := l.store.GetIssue(issueID)
	if err != nil {
		return err
	}
	issue.BotPostID = botPostID
	return l.store.SaveIssue(issue)
}

func (l *listManager) GetIssueList(userID, listID string) ([]*ExtendedIssue, error) {
	irs, err := l.store.GetList(userID, listID)
	if err != nil {
		return nil, err
	}

	extendedIssues := []*ExtendedIssue{}
	for _, ir := range irs {
		issue, err := l.store.GetIssue(ir.IssueID)
		if err != nil {
			continue
		}

		extendedIssue := l.extendIssueInfo(issue, ir)
		extendedIssues = append(extendedIssues, extendedIssue)
	}

	return extendedIssues, nil
}

func (l *listManager) GetAllList(userID string) (listsIssue *ListsIssue, err error) {
	inListIssue, err := l.GetIssueList(userID, InListKey)
	if err != nil {
		return nil, err
	}
	myListIssue, err := l.GetIssueList(userID, MyListKey)
	if err != nil {
		return nil, err
	}
	outListIssue, err := l.GetIssueList(userID, OutListKey)
	if err != nil {
		return nil, err
	}
	return &ListsIssue{
		In:  inListIssue,
		My:  myListIssue,
		Out: outListIssue,
	}, nil
}

func (l *listManager) CompleteIssue(userID, issueID string) (issue *Issue, foreignID string, listToUpdate string, err error) {
	issueList, ir, _ := l.store.GetIssueListAndReference(userID, issueID)
	if ir == nil {
		return nil, "", issueList, fmt.Errorf("cannot find element")
	}

	// Remove from both MyListKey and InListKey if present (for accepted received tasks)
	removedPrimary := false
	if err = l.store.RemoveReference(userID, issueID, MyListKey); err == nil {
		removedPrimary = true
	}
	if err = l.store.RemoveReference(userID, issueID, InListKey); err == nil {
		removedPrimary = true
	}
	if !removedPrimary {
		if err = l.store.RemoveReference(userID, issueID, issueList); err != nil {
			return nil, "", issueList, err
		}
	}

	issue, err = l.store.GetAndRemoveIssue(issueID)
	if err != nil {
		l.api.LogError("cannot remove issue, Err=", err.Error())
	}

	ownList := historyListFor(issueList, ir)
	if ir.ForeignUserID == "" {
		l.recordHistoryForBoth(userID, issue, ownList, ir, nil, HistoryStatusCompleted, "")
		return issue, "", issueList, nil
	}

	l.removeForeignReferences(ir)

	foreignIssue, foreignErr := l.store.GetAndRemoveIssue(ir.ForeignIssueID)
	l.recordHistoryForBoth(userID, issue, ownList, ir, foreignIssue, HistoryStatusCompleted, "")
	if foreignErr != nil {
		l.api.LogError("cannot clean foreigner issue after complete, Err=", foreignErr.Error())
	} else if foreignIssue != nil {
		if issue != nil && issue.BotPostID != "" && foreignIssue.BotPostID == "" {
			foreignIssue.BotPostID = issue.BotPostID
		}
		if issue != nil {
			foreignIssue.NoticePostID = issue.NoticePostID
		}
		issue = foreignIssue
	}

	return issue, ir.ForeignUserID, issueList, nil
}

// removeForeignReferences removes the references of the other party's copy of a todo from every
// list. The other party may hold it in Out (sender), In (receiver) and, once accepted, My too.
func (l *listManager) removeForeignReferences(ir *IssueRef) {
	for _, key := range []string{OutListKey, InListKey, MyListKey} {
		// "cannot find issue" just means the copy is not in that list
		_ = l.store.RemoveReference(ir.ForeignUserID, ir.ForeignIssueID, key)
	}
}

// EditResult describes the outcome of EditIssue: the other party and the values before the edit.
type EditResult struct {
	ForeignUserID  string
	List           string
	OldMessage     string
	OldDescription string
	OldMeta        TaskMeta
	PostPermalink  string
	// Number is shown as the task ID; 0 for a todo without one.
	Number int64
	// Meta is the due date, due time and rank after the edit.
	Meta TaskMeta
}

// EditIssue updates the message, description and, when newMeta is not nil, the due date / time and
// rank of an issue. A nil newMeta leaves them as they are.
func (l *listManager) EditIssue(userID, issueID, newMessage, newDescription string, newMeta *TaskMeta) (*EditResult, error) {
	issue, err := l.store.GetIssue(issueID)
	if err != nil {
		return nil, err
	}

	list, ir, _ := l.store.GetIssueListAndReference(userID, issueID)
	if ir == nil {
		return nil, errors.New("reference not found")
	}

	result := &EditResult{
		ForeignUserID:  ir.ForeignUserID,
		List:           list,
		OldMessage:     issue.Message,
		OldDescription: issue.Description,
		OldMeta:        issue.TaskMeta,
		PostPermalink:  issue.PostPermalink,
		Number:         issue.Number,
	}

	isEditedByReceiver := list == InListKey || (list == MyListKey && ir.ForeignUserID != "")
	// Saving without any change must not count as an edit.
	changed := newMessage != issue.Message || newDescription != issue.Description || (newMeta != nil && *newMeta != issue.TaskMeta)
	editor := ""
	editedAt := int64(0)
	if changed {
		editor = l.GetUserName(userID)
		editedAt = model.GetMillis()
	}

	if ir.ForeignIssueID != "" {
		foreignIssue, foreignErr := l.store.GetIssue(ir.ForeignIssueID)
		if foreignErr == nil {
			result.OldMessage = foreignIssue.Message
			result.OldDescription = foreignIssue.Description
			result.OldMeta = foreignIssue.TaskMeta
			if result.PostPermalink == "" {
				result.PostPermalink = foreignIssue.PostPermalink
			}
			foreignIssue.Message = newMessage
			foreignIssue.Description = newDescription
			if newMeta != nil {
				foreignIssue.TaskMeta = *newMeta
			}
			if isEditedByReceiver {
				foreignIssue.EditedByReceiver = true
			}
			if changed {
				foreignIssue.EditedBy = editor
				foreignIssue.EditedAt = editedAt
			}
			foreignErr = l.store.SaveIssue(foreignIssue)
			if foreignErr != nil {
				l.api.LogError("cannot edit foreign issue after edit", "error", foreignErr.Error())
			}
		}
	}

	issue.Message = newMessage
	issue.Description = newDescription
	if changed {
		issue.EditedBy = editor
		issue.EditedAt = editedAt
	}
	if newMeta != nil {
		issue.TaskMeta = *newMeta
	}
	if err = l.store.SaveIssue(issue); err != nil {
		return nil, err
	}

	result.Meta = issue.TaskMeta
	return result, nil
}

func (l *listManager) ChangeAssignment(issueID string, userID string, sendTo string) (issue *Issue, oldOwner string, receiverIssueID string, oldBotPostID string, err error) {
	issue, err = l.store.GetIssue(issueID)
	if err != nil {
		return nil, "", "", "", err
	}

	list, ir, _ := l.store.GetIssueListAndReference(userID, issueID)
	if ir == nil {
		return nil, "", "", "", errors.New("reference not found")
	}

	if (list == InListKey) || (ir.ForeignIssueID != "" && list == MyListKey) {
		return nil, "", "", "", errors.New("trying to change the assignment of a todo not owned")
	}

	// Assigning an unassigned todo of one's own list to oneself changes nothing.
	// Without this, a request from oneself to oneself would be created.
	if userID == sendTo && list == MyListKey && ir.ForeignUserID == "" {
		return issue, "", "", "", nil
	}

	if ir.ForeignUserID != "" {
		_ = l.store.RemoveReference(ir.ForeignUserID, ir.ForeignIssueID, InListKey)
		_ = l.store.RemoveReference(ir.ForeignUserID, ir.ForeignIssueID, MyListKey)

		removedIssue, err := l.store.GetAndRemoveIssue(ir.ForeignIssueID)
		if err != nil {
			l.api.LogError("cannot remove issue", "err", err.Error())
		} else {
			if removedIssue != nil {
				oldBotPostID = removedIssue.BotPostID
			}
			// The previous assignee loses the todo: keep it in their deleted history
			l.recordHistory(ir.ForeignUserID, removedIssue, HistoryListIn, HistoryStatusDeleted, userID, userID, nil, "")
		}
	}

	if userID == sendTo && list == OutListKey {
		if err := l.store.RemoveReference(userID, issueID, OutListKey); err != nil {
			return nil, "", "", "", err
		}

		if err := l.store.AddReference(userID, issueID, MyListKey, "", ""); err != nil {
			return nil, "", "", "", err
		}

		return issue, ir.ForeignUserID, "", oldBotPostID, nil
	}

	if userID != sendTo {
		if err := l.store.RemoveReference(userID, issueID, list); err != nil {
			return nil, "", "", "", err
		}
	}

	receiverIssue := newIssue(issue.Message, issue.PostPermalink, issue.Description, issue.PostID, issue.TaskMeta)
	receiverIssue.Number = issue.Number
	if err := l.store.SaveIssue(receiverIssue); err != nil {
		return nil, "", "", "", err
	}

	if err := l.store.AddReference(userID, issueID, OutListKey, sendTo, receiverIssue.ID); err != nil {
		return nil, "", "", "", err
	}

	if err := l.store.AddReference(sendTo, receiverIssue.ID, InListKey, userID, issue.ID); err != nil {
		return nil, "", "", "", err
	}

	return issue, ir.ForeignUserID, receiverIssue.ID, oldBotPostID, nil
}

func (l *listManager) AcceptIssue(userID, issueID string) (acceptedIssue *Issue, foreignUserID string, foreignIssueID string, outErr error) {
	issue, err := l.store.GetIssue(issueID)
	if err != nil {
		return nil, "", "", err
	}

	ir, _, err := l.store.GetIssueReference(userID, issueID, InListKey)
	if err != nil {
		return nil, "", "", err
	}
	if ir == nil {
		return nil, "", "", fmt.Errorf("element reference not found")
	}

	// Keep the reference in InListKey AND add to MyListKey so it appears in both lists after acceptance
	if _, _, myErr := l.store.GetIssueReference(userID, issueID, MyListKey); myErr != nil {
		if addErr := l.store.AddReference(userID, issueID, MyListKey, ir.ForeignUserID, ir.ForeignIssueID); addErr != nil {
			return nil, "", "", addErr
		}
	}

	acceptedAt := model.GetMillis()
	issue.Accepted = true
	issue.AcceptAt = acceptedAt
	if saveErr := l.store.SaveIssue(issue); saveErr != nil {
		l.api.LogError("cannot mark receiver issue as accepted", "error", saveErr.Error())
	}

	if ir.ForeignIssueID != "" {
		if foreignIssue, foreignErr := l.store.GetIssue(ir.ForeignIssueID); foreignErr == nil && foreignIssue != nil {
			foreignIssue.Accepted = true
			foreignIssue.AcceptAt = acceptedAt
			if saveErr := l.store.SaveIssue(foreignIssue); saveErr != nil {
				l.api.LogError("cannot mark sender issue as accepted", "error", saveErr.Error())
			}
		}
	}

	return issue, ir.ForeignUserID, ir.ForeignIssueID, nil
}

// IsPendingRequest reports whether removing the todo would decline a request: the user received
// it from someone else and has not accepted it (added in this fork).
func (l *listManager) IsPendingRequest(userID, issueID string) bool {
	issueList, ir, _ := l.store.GetIssueListAndReference(userID, issueID)
	if ir == nil || historyListFor(issueList, ir) != HistoryListIn {
		return false
	}
	issue, err := l.store.GetIssue(issueID)
	return err != nil || issue == nil || !issue.Accepted
}

// RemoveIssue removes the todo from the lists of both parties. declineReason is kept in their
// history when the removal declines a request.
func (l *listManager) RemoveIssue(userID, issueID, declineReason string) (outIssue *Issue, foreignID string, isSender bool, listToUpdate string, outErr error) {
	issueList, ir, _ := l.store.GetIssueListAndReference(userID, issueID)
	if ir == nil {
		return nil, "", false, issueList, fmt.Errorf("cannot find element")
	}

	// Remove from all lists of userID (both MyListKey and InListKey if accepted)
	removedAny := false
	if err := l.store.RemoveReference(userID, issueID, MyListKey); err == nil {
		removedAny = true
	}
	if err := l.store.RemoveReference(userID, issueID, InListKey); err == nil {
		removedAny = true
	}
	if err := l.store.RemoveReference(userID, issueID, OutListKey); err == nil {
		removedAny = true
	}
	if !removedAny {
		if err := l.store.RemoveReference(userID, issueID, issueList); err != nil {
			return nil, "", false, issueList, err
		}
	}

	issue, err := l.store.GetAndRemoveIssue(issueID)
	if err != nil {
		l.api.LogError("cannot remove issue, Err=", err.Error())
	}

	ownList := historyListFor(issueList, ir)
	if ir.ForeignUserID == "" {
		l.recordHistoryForBoth(userID, issue, ownList, ir, nil, HistoryStatusDeleted, "")
		return issue, "", false, issueList, nil
	}

	foreignList, _, _ := l.store.GetIssueListAndReference(ir.ForeignUserID, ir.ForeignIssueID)

	_ = l.store.RemoveReference(ir.ForeignUserID, ir.ForeignIssueID, OutListKey)
	_ = l.store.RemoveReference(ir.ForeignUserID, ir.ForeignIssueID, InListKey)
	_ = l.store.RemoveReference(ir.ForeignUserID, ir.ForeignIssueID, MyListKey)

	foreignIssue, foreignErr := l.store.GetAndRemoveIssue(ir.ForeignIssueID)

	// A receiver removing a todo sent to them is treated as declining it
	// (an accepted todo is a normal deletion)
	status := HistoryStatusDeleted
	if ownList == HistoryListIn && (issue == nil || !issue.Accepted) {
		status = HistoryStatusDeclined
	}
	if status != HistoryStatusDeclined {
		declineReason = ""
	}
	l.recordHistoryForBoth(userID, issue, ownList, ir, foreignIssue, status, declineReason)

	switch {
	case foreignErr != nil:
		l.api.LogError("cannot clean foreigner issue after remove, Err=", foreignErr.Error())
	case issue == nil:
		issue = foreignIssue
	case issue.BotPostID == "" && foreignIssue != nil && foreignIssue.BotPostID != "":
		issue.BotPostID = foreignIssue.BotPostID
	}

	return issue, ir.ForeignUserID, foreignList == OutListKey, issueList, nil
}

func (l *listManager) PopIssue(userID string) (issue *Issue, foreignID string, err error) {
	ir, err := l.store.PopReference(userID, MyListKey)
	if err != nil {
		return nil, "", err
	}

	if ir == nil {
		return nil, "", errors.New("unexpected nil for issue reference")
	}

	_ = l.store.RemoveReference(userID, ir.IssueID, InListKey)

	issue, err = l.store.GetAndRemoveIssue(ir.IssueID)
	if err != nil {
		l.api.LogError("cannot remove issue after pop, Err=", err.Error())
	}

	ownList := historyListFor(MyListKey, ir)
	if ir.ForeignUserID == "" {
		l.recordHistoryForBoth(userID, issue, ownList, ir, nil, HistoryStatusCompleted, "")
		return issue, "", nil
	}

	l.removeForeignReferences(ir)
	foreignIssue, foreignErr := l.store.GetAndRemoveIssue(ir.ForeignIssueID)
	l.recordHistoryForBoth(userID, issue, ownList, ir, foreignIssue, HistoryStatusCompleted, "")
	if foreignErr != nil {
		l.api.LogError("cannot clean foreigner issue after pop, Err=", foreignErr.Error())
	} else if foreignIssue != nil {
		if issue != nil && issue.BotPostID != "" && foreignIssue.BotPostID == "" {
			foreignIssue.BotPostID = issue.BotPostID
		}
		if issue != nil {
			foreignIssue.NoticePostID = issue.NoticePostID
		}
		issue = foreignIssue
	}

	return issue, ir.ForeignUserID, nil
}

func (l *listManager) BumpIssue(userID, issueID string) (todo *Issue, receiver string, foreignIssueID string, outErr error) {
	ir, _, err := l.store.GetIssueReference(userID, issueID, OutListKey)
	if err != nil {
		return nil, "", "", err
	}

	if ir == nil {
		return nil, "", "", fmt.Errorf("cannot find sender issue")
	}

	err = l.store.BumpReference(ir.ForeignUserID, ir.ForeignIssueID, InListKey)
	if err != nil {
		return nil, "", "", err
	}

	issue, err := l.store.GetIssue(ir.ForeignIssueID)
	if err != nil {
		l.api.LogError("cannot find foreigner issue after bump, Err=", err.Error())
		return nil, "", "", nil
	}

	return issue, ir.ForeignUserID, ir.ForeignIssueID, nil
}

func (l *listManager) GetIssueForHelp(userID, issueID string) (issue *Issue, requesterID string, err error) {
	issue, err = l.store.GetIssue(issueID)
	if err != nil {
		return nil, "", err
	}

	ir, _, inErr := l.store.GetIssueReference(userID, issueID, InListKey)
	if inErr != nil || ir == nil {
		ir, _, _ = l.store.GetIssueReference(userID, issueID, MyListKey)
	}
	if ir == nil || ir.ForeignUserID == "" {
		return nil, "", errors.New("requester not found for issue")
	}

	return issue, ir.ForeignUserID, nil
}

func (l *listManager) GetUserName(userID string) string {
	user, err := l.api.GetUser(userID)
	if err != nil {
		return translate(localeEN, "common.someone")
	}
	return user.Username
}

func (l *listManager) extendIssueInfo(issue *Issue, ir *IssueRef) *ExtendedIssue {
	if issue == nil || ir == nil {
		return nil
	}

	feIssue := &ExtendedIssue{
		Issue: *issue,
	}

	if ir.ForeignUserID == "" {
		return feIssue
	}

	list, _, n := l.store.GetIssueListAndReference(ir.ForeignUserID, ir.ForeignIssueID)

	var listName string
	switch list {
	case MyListKey:
		listName = MyListKey
	case InListKey:
		listName = InFlag
	case OutListKey:
		listName = OutFlag
	}

	userName := l.GetUserName(ir.ForeignUserID)

	feIssue.ForeignUser = userName
	feIssue.ForeignList = listName
	feIssue.ForeignPosition = n

	return feIssue
}
