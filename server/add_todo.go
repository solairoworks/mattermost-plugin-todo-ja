// Added in this fork: adding a todo for one person or for several people at once. Each assignee gets
// a todo of their own, which is accepted, edited and completed independently of the others.

package main

import (
	"encoding/json"
	"net/http"

	"github.com/pkg/errors"
)

const (
	// MaxBulkAssignees is the most people one request can add a todo for. Every assignee costs
	// several KV writes and a bot DM.
	MaxBulkAssignees = 30

	// AddStatusAdded marks an assignee who got the todo
	AddStatusAdded = "added"
	// AddStatusBlocked marks an assignee who does not accept task requests
	AddStatusBlocked = "blocked"
	// AddStatusFailed marks an assignee whose todo could not be added
	AddStatusFailed = "failed"
)

// AddResult tells what became of the todo for one assignee. Username is empty for a todo added
// without an assignee.
type AddResult struct {
	Username string `json:"username"`
	Status   string `json:"status"`
}

// AddResponse is the body returned by POST /add.
type AddResponse struct {
	Results []AddResult `json:"results"`
}

// addOutcome describes what addTodoFor did.
type addOutcome struct {
	status string
	// receiver is the username of the other person the todo is for. It is empty for a todo kept by
	// the sender.
	receiver string
	number   int64
}

// addFailure is the error response of a request for a single assignee.
type addFailure struct {
	code  int
	title string
	err   error
}

// addTodoFor adds the todo of request for sendTo (a username, or "" for the sender) and tells that
// person. The sender's lists are not refreshed and nothing is posted in the thread: the caller does
// both once for all assignees.
func (p *Plugin) addTodoFor(userID, executorLocale, sendTo string, request *AddAPIRequest) (*addOutcome, *addFailure) {
	receiverID := userID
	receiverName := ""
	if sendTo != "" {
		receiver, appErr := p.API.GetUserByUsername(sendTo)
		if appErr != nil {
			return nil, &addFailure{http.StatusInternalServerError, "Unable to find user", appErr}
		}
		receiverID = receiver.Id
		receiverName = receiver.Username
	}

	if receiverID == userID {
		issue, err := p.listManager.AddIssue(userID, request.Message, request.PostPermalink, request.Description, request.PostID, request.TaskMeta)
		if err != nil {
			return nil, &addFailure{http.StatusInternalServerError, ErrorMsgAddIssue, err}
		}
		p.trackAddIssue(userID, sourceWebapp, request.PostID != "")
		return &addOutcome{status: AddStatusAdded, number: issue.Number}, nil
	}

	allowed, err := p.getAllowIncomingTaskRequestsPreference(receiverID)
	if err != nil {
		p.API.LogError("Error when getting allow incoming task request preference, err=", err)
		allowed = true
	}
	if !allowed {
		p.PostBotCardDM(userID, &CardNotification{
			CardType:      CardTypeBlocked,
			HeaderMessage: translate(executorLocale, "command.send.blocked", receiverName),
			Todo:          request.Message,
			Description:   request.Description,
			PostPermalink: request.PostPermalink,
			Meta:          request.TaskMeta,
			Requester:     p.listManager.GetUserName(userID),
			Assignee:      receiverName,
		})
		return &addOutcome{status: AddStatusBlocked, receiver: receiverName}, nil
	}

	issueID, number, err := p.listManager.SendIssue(userID, receiverID, request.Message, request.PostPermalink, request.Description, request.PostID, request.TaskMeta)
	if err != nil {
		return nil, &addFailure{http.StatusInternalServerError, "Unable to send issue", err}
	}
	p.trackSendIssue(userID, sourceWebapp, request.PostID != "")
	p.sendRefreshEvent(receiverID, []string{InListKey})

	senderName := p.listManager.GetUserName(userID)
	receiverMessage := p.localizeForUser(receiverID, "dm.received_new_todo", senderName)
	botPost := p.PostBotCustomDM(receiverID, receiverMessage, request.Message, request.Description, request.PostPermalink, issueID, senderName, receiverName, request.TaskMeta, number)
	if botPost != nil {
		_ = p.listManager.SetIssueBotPostID(issueID, botPost.Id)
	}

	return &addOutcome{status: AddStatusAdded, receiver: receiverName, number: number}, nil
}

// addForEach adds the todo of request for every username of its list. One assignee failing does not
// stop the others.
func (p *Plugin) addForEach(userID, executorLocale string, request *AddAPIRequest) []AddResult {
	results := make([]AddResult, 0, len(request.SendToList))
	var sent []CardAssignee
	addedOwn := false

	for _, username := range request.SendToList {
		outcome, failure := p.addTodoFor(userID, executorLocale, username, request)
		if failure != nil {
			p.API.LogError(failure.title, "username", username, "err", failure.err.Error())
			results = append(results, AddResult{Username: username, Status: AddStatusFailed})
			continue
		}
		results = append(results, AddResult{Username: username, Status: outcome.status})

		switch {
		case outcome.status != AddStatusAdded:
		case outcome.receiver == "":
			addedOwn = true
		default:
			sent = append(sent, CardAssignee{Username: outcome.receiver, Number: outcome.number})
		}
	}

	var lists []string
	if addedOwn {
		lists = append(lists, MyListKey)
	}
	if len(sent) > 0 {
		lists = append(lists, OutListKey)
	}
	if len(lists) > 0 {
		p.sendRefreshEvent(userID, lists)
	}

	p.replySentTodo(userID, executorLocale, request, sent)

	return results
}

// replySentTodo posts one reply in the thread of the post the todo was made from, however many
// people it was sent to. A todo kept by the sender is not announced: the reply would mention the
// sender and notify everyone following the thread.
func (p *Plugin) replySentTodo(userID, executorLocale string, request *AddAPIRequest, sent []CardAssignee) {
	if request.PostID == "" || len(sent) == 0 {
		return
	}

	senderName := p.listManager.GetUserName(userID)
	card := &CardNotification{
		CardType:      CardTypeRequest,
		Todo:          request.Message,
		Description:   request.Description,
		PostPermalink: request.PostPermalink,
		Meta:          request.TaskMeta,
		ActorName:     senderName,
	}
	if len(sent) == 1 {
		card.HeaderMessage = translate(executorLocale, "thread.sent_todo", senderName, sent[0].Username)
		card.Number = sent[0].Number
		card.Requester = senderName
		card.Assignee = sent[0].Username
	} else {
		card.HeaderMessage = translate(executorLocale, "thread.sent_todo_bulk", senderName, len(sent))
		card.Assignees = sent
	}
	p.postReplyIfNeeded(request.PostID, executorLocale, card)
}

func (p *Plugin) writeAddResponse(w http.ResponseWriter, results []AddResult) {
	body, err := json.Marshal(AddResponse{Results: results})
	if err != nil {
		p.handleErrorWithCode(w, http.StatusInternalServerError, "Unable to marshal the result of adding a todo", errors.WithStack(err))
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if _, err := w.Write(body); err != nil {
		p.API.LogError("Unable to write json response while adding a todo", "err", err.Error())
	}
}
