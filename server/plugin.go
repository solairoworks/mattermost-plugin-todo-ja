package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"runtime/debug"
	"strconv"
	"sync"
	"time"

	"github.com/gorilla/mux"
	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin"
	"github.com/mattermost/mattermost/server/public/pluginapi"
	"github.com/mattermost/mattermost/server/public/pluginapi/experimental/telemetry"
	"github.com/pkg/errors"
)

const (
	// WSEventRefresh is the WebSocket event for refreshing the Todo list
	WSEventRefresh = "refresh"

	// WSEventConfigUpdate is the WebSocket event to update the Todo list's configurations on webapp
	WSEventConfigUpdate = "config_update"

	ErrorMsgAddIssue = "Unable to add issue"

	threadAcceptedTodoKey = "thread.accepted_todo"
	threadDeclinedTodoKey = "thread.declined_todo"

	statusAccepted  = "accepted"
	statusDeclined  = "declined"
	statusCompleted = "completed"
	statusDeleted   = "deleted"

	// Follow-up answers on a declined card (added in this fork).
	propFollowUp     = "followUp"
	followUpReassign = "reassign"
	followUpAck      = "ack"
)

// ListManager represents the logic on the lists
type ListManager interface {
	// AddIssue adds a todo to userID's myList with the message
	AddIssue(userID, message, postPermalink, description, postID string, meta TaskMeta) (*Issue, error)
	// SendIssue sends the todo with the message from senderID to receiverID and returns the receiver's issueID and the task number
	SendIssue(senderID, receiverID, message, postPermalink, description, postID string, meta TaskMeta) (string, int64, error)
	// SetIssueBotPostID stores the Bot DM post ID associated with an issue
	SetIssueBotPostID(issueID, botPostID string) error
	// GetIssueList gets the todos on listID for userID
	GetIssueList(userID, listID string) ([]*ExtendedIssue, error)
	// GetAllList get all issues
	GetAllList(userID string) (*ListsIssue, error)
	// CompleteIssue completes the todo issueID for userID, and returns the issue and the foreign ID if any
	CompleteIssue(userID, issueID string) (issue *Issue, foreignID string, listToUpdate string, err error)
	// AcceptIssue adds the todo issueID of userID to myList while keeping it in inbox, and returns the issue, foreignUserID, and foreignIssueID if any
	AcceptIssue(userID, issueID string) (acceptedIssue *Issue, foreignUserID string, foreignIssueID string, err error)
	// RemoveIssue removes the todo issueID for userID and returns the issue, the foreign ID if any and whether the user sent the todo to someone else
	RemoveIssue(userID, issueID string) (issue *Issue, foreignID string, isSender bool, listToUpdate string, err error)
	// PopIssue the first element of myList for userID and returns the issue and the foreign ID if any
	PopIssue(userID string) (issue *Issue, foreignID string, err error)
	// BumpIssue moves a issueID sent by userID to the top of its receiver inbox list
	BumpIssue(userID string, issueID string) (todo *Issue, receiver string, foreignIssueID string, err error)
	// EditIssue updates the message, description and (when newMeta is not nil) the due date / time and rank on an issue
	EditIssue(userID string, issueID string, newMessage string, newDescription string, newMeta *TaskMeta) (*EditResult, error)
	// ChangeAssignment updates an issue to assign a different person
	ChangeAssignment(issueID string, userID string, sendTo string) (issue *Issue, oldOwner string, receiverIssueID string, oldBotPostID string, err error)
	// GetIssueForHelp retrieves the issue and requester userID for a help request
	GetIssueForHelp(userID string, issueID string) (issue *Issue, requesterID string, err error)
	// GetUserName returns the readable username from userID
	GetUserName(userID string) string
	// GetHistory returns the completed / deleted todos of userID within the retention period
	GetHistory(userID string) (*HistoryResponse, error)
	// ReopenIssue puts a todo that userID completed or deleted back into the open lists
	ReopenIssue(userID, issueID string) (*ReopenResult, error)
	// SetIssueNoticePostID stores the card of the requester's DM that later cards reply to
	SetIssueNoticePostID(issueID, postID string) error
	// RecordNoticePost stores that card for a todo userID just closed, to be used when reopening it
	RecordNoticePost(userID, issueID, postID string)
}

// Plugin implements the interface expected by the Mattermost server to communicate between the server and plugin processes.
type Plugin struct {
	plugin.MattermostPlugin
	client *pluginapi.Client

	BotUserID string

	// configurationLock synchronizes access to the configuration.
	configurationLock sync.RWMutex

	router *mux.Router

	// configuration is the active plugin configuration. Consult getConfiguration and
	// setConfiguration for usage.
	configuration *configuration

	listManager ListManager

	telemetryClient telemetry.Client
	tracker         telemetry.Tracker
}

func (p *Plugin) OnActivate() error {
	config := p.getConfiguration()
	if err := config.IsValid(); err != nil {
		return err
	}

	if p.client == nil {
		p.client = pluginapi.NewClient(p.API, p.Driver)
	}

	botID, err := p.client.Bot.EnsureBot(&model.Bot{
		Username:    "todo",
		DisplayName: "Todo Bot",
		Description: "Created by the Todo plugin.",
	})
	if err != nil {
		return errors.Wrap(err, "failed to ensure todo bot")
	}
	p.BotUserID = botID

	p.listManager = NewListManager(p.API, func() int {
		return p.getConfiguration().GetHistoryRetentionDays()
	})

	p.initializeAPI()

	p.telemetryClient, err = newTelemetryClient(rudderWriteKey, rudderDataPlaneURL)
	if err != nil {
		p.API.LogWarn("telemetry client not started", "error", err.Error())
	} else if p.telemetryClient == nil {
		p.API.LogDebug("telemetry is disabled because no RudderStack credentials were set at build time")
	}

	return p.API.RegisterCommand(p.getCommand())
}

func (p *Plugin) OnDeactivate() error {
	if p.telemetryClient != nil {
		err := p.telemetryClient.Close()
		if err != nil {
			p.API.LogWarn("OnDeactivate: failed to close telemetryClient", "error", err.Error())
		}
	}

	return nil
}

func (p *Plugin) initializeAPI() {
	p.router = mux.NewRouter()
	p.router.Use(p.withRecovery)

	p.router.HandleFunc("/add", p.checkAuth(p.handleAdd)).Methods(http.MethodPost)
	p.router.HandleFunc("/lists", p.checkAuth(p.handleLists)).Methods(http.MethodGet)
	p.router.HandleFunc("/history", p.checkAuth(p.handleHistory)).Methods(http.MethodGet)
	p.router.HandleFunc("/reopen", p.checkAuth(p.handleReopen)).Methods(http.MethodPost)
	p.router.HandleFunc("/remove", p.checkAuth(p.handleRemove)).Methods(http.MethodPost)
	p.router.HandleFunc("/complete", p.checkAuth(p.handleComplete)).Methods(http.MethodPost)
	p.router.HandleFunc("/accept", p.checkAuth(p.handleAccept)).Methods(http.MethodPost)
	p.router.HandleFunc("/decline", p.checkAuth(p.handleDecline)).Methods(http.MethodPost)
	p.router.HandleFunc("/card_followup", p.checkAuth(p.handleCardFollowUp)).Methods(http.MethodPost)
	p.router.HandleFunc("/bump", p.checkAuth(p.handleBump)).Methods(http.MethodPost)
	p.router.HandleFunc("/telemetry", p.checkAuth(p.handleTelemetry)).Methods(http.MethodPost)
	p.router.HandleFunc("/config", p.checkAuth(p.handleConfig)).Methods(http.MethodGet)
	p.router.HandleFunc("/edit", p.checkAuth(p.handleEdit)).Methods(http.MethodPut, http.MethodPost)
	p.router.HandleFunc("/change_assignment", p.checkAuth(p.handleChangeAssignment)).Methods(http.MethodPost)
	p.router.HandleFunc("/help", p.checkAuth(p.handleHelp)).Methods(http.MethodPost)

	// 404 handler
	p.router.Handle("{anything:.*}", http.NotFoundHandler())
}

// ServeHTTP demonstrates a plugin that handles HTTP requests by greeting the world.
func (p *Plugin) ServeHTTP(_ *plugin.Context, w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	p.router.ServeHTTP(w, r)
}

func (p *Plugin) withRecovery(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if x := recover(); x != nil {
				p.API.LogWarn("Recovered from a panic",
					"url", r.URL.String(),
					"error", x,
					"stack", string(debug.Stack()))
			}
		}()

		next.ServeHTTP(w, r)
	})
}

func (p *Plugin) checkAuth(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID := r.Header.Get("Mattermost-User-ID")
		if userID == "" {
			http.Error(w, "Not authorized", http.StatusUnauthorized)
			return
		}

		handler(w, r)
	}
}

func (p *Plugin) handleTelemetry(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	telemetryRequest, err := GetTelemetryPayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get telemetry payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = telemetryRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate telemetry payload.", err)
		return
	}

	if telemetryRequest.Event != "" {
		p.trackFrontend(userID, telemetryRequest.Event, telemetryRequest.Properties)
	}
}

func (p *Plugin) handleAdd(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	executorLocale := p.getUserLocale(userID)

	addRequest, err := GetAddIssuePayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get add issue payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = addRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate add issue payload.", err)
		return
	}

	if addRequest.SendTo == "" {
		_, err = p.listManager.AddIssue(userID, addRequest.Message, addRequest.PostPermalink, addRequest.Description, addRequest.PostID, addRequest.TaskMeta)
		if err != nil {
			p.API.LogError(ErrorMsgAddIssue, "err", err.Error())
			p.handleErrorWithCode(w, http.StatusInternalServerError, ErrorMsgAddIssue, err)
			return
		}

		p.trackAddIssue(userID, sourceWebapp, addRequest.PostID != "")

		// A todo kept for oneself is not announced in the thread: the bot reply
		// would mention the executor and notify everyone following the thread.
		p.sendRefreshEvent(userID, []string{MyListKey})

		return
	}

	receiver, appErr := p.API.GetUserByUsername(addRequest.SendTo)
	if appErr != nil {
		msg := "Unable to find user"
		p.API.LogError(msg, "err", appErr.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, appErr)
		return
	}

	if receiver.Id == userID {
		_, err = p.listManager.AddIssue(userID, addRequest.Message, addRequest.PostPermalink, addRequest.Description, addRequest.PostID, addRequest.TaskMeta)
		if err != nil {
			p.API.LogError(ErrorMsgAddIssue, "err", err.Error())
			p.handleErrorWithCode(w, http.StatusInternalServerError, ErrorMsgAddIssue, err)
			return
		}

		p.trackAddIssue(userID, sourceWebapp, addRequest.PostID != "")

		// A todo kept for oneself is not announced in the thread: the bot reply
		// would mention the executor and notify everyone following the thread.
		p.sendRefreshEvent(userID, []string{MyListKey})
		return
	}

	receiverAllowIncomingTaskRequestsPreference, err := p.getAllowIncomingTaskRequestsPreference(receiver.Id)
	if err != nil {
		p.API.LogError("Error when getting allow incoming task request preference, err=", err)
		receiverAllowIncomingTaskRequestsPreference = true
	}
	if !receiverAllowIncomingTaskRequestsPreference {
		p.PostBotCardDM(userID, &CardNotification{
			CardType:      CardTypeBlocked,
			HeaderMessage: translate(executorLocale, "command.send.blocked", receiver.Username),
			Todo:          addRequest.Message,
			Description:   addRequest.Description,
			PostPermalink: addRequest.PostPermalink,
			Meta:          addRequest.TaskMeta,
			Requester:     p.listManager.GetUserName(userID),
			Assignee:      receiver.Username,
		})
		return
	}

	issueID, number, err := p.listManager.SendIssue(userID, receiver.Id, addRequest.Message, addRequest.PostPermalink, addRequest.Description, addRequest.PostID, addRequest.TaskMeta)
	if err != nil {
		msg := "Unable to send issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.trackSendIssue(userID, sourceWebapp, addRequest.PostID != "")

	p.sendRefreshEvent(userID, []string{OutListKey})
	p.sendRefreshEvent(receiver.Id, []string{InListKey})

	senderName := p.listManager.GetUserName(userID)
	receiverMessage := p.localizeForUser(receiver.Id, "dm.received_new_todo", senderName)
	botPost := p.PostBotCustomDM(receiver.Id, receiverMessage, addRequest.Message, addRequest.Description, addRequest.PostPermalink, issueID, senderName, receiver.Username, addRequest.TaskMeta, number)
	if botPost != nil {
		_ = p.listManager.SetIssueBotPostID(issueID, botPost.Id)
	}

	p.postReplyIfNeeded(addRequest.PostID, executorLocale, &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: translate(executorLocale, "thread.sent_todo", senderName, addRequest.SendTo),
		Todo:          addRequest.Message,
		Description:   addRequest.Description,
		PostPermalink: addRequest.PostPermalink,
		Meta:          addRequest.TaskMeta,
		Number:        number,
		ActorName:     senderName,
		Requester:     senderName,
		Assignee:      receiver.Username,
	})
}

func (p *Plugin) postReplyIfNeeded(postID, locale string, card *CardNotification) {
	if postID != "" {
		err := p.ReplyPostBot(postID, locale, card)
		if err != nil {
			p.API.LogError(err.Error())
		}
	}
}

// requestRelation returns the usernames of the requester and the assignee of a
// todo shared between userID and foreignID. Without a foreign user the todo is
// userID's own.
func (p *Plugin) requestRelation(userID, foreignID string, userIsRequester bool) (requester, assignee string) {
	userName := p.listManager.GetUserName(userID)
	if foreignID == "" {
		return userName, ""
	}
	foreignName := p.listManager.GetUserName(foreignID)
	if userIsRequester {
		return userName, foreignName
	}
	return foreignName, userName
}

// trustedBotPostID returns postID only when it is a card the Todo bot sent in the DM with userID.
// The ID comes from the request, so it must not be used to change any other post.
func (p *Plugin) trustedBotPostID(postID, userID string) string {
	if postID == "" {
		return ""
	}
	post, appErr := p.API.GetPost(postID)
	if appErr != nil || post == nil || post.UserId != p.BotUserID || post.Type != "custom_todo" {
		return ""
	}
	channel, appErr := p.API.GetDirectChannel(userID, p.BotUserID)
	if appErr != nil || channel == nil || channel.Id != post.ChannelId {
		return ""
	}
	return postID
}

func (p *Plugin) updateBotPostResponseStatus(postID, status string) {
	if postID == "" || status == "" {
		return
	}

	post, appErr := p.API.GetPost(postID)
	if appErr != nil || post == nil {
		if appErr != nil {
			p.API.LogWarn("Unable to get bot post to update response status", "post_id", postID, "err", appErr.Error())
		}
		return
	}

	if post.Props == nil {
		post.Props = model.StringInterface{}
	}
	post.Props["respondedStatus"] = status

	if _, appErr = p.API.UpdatePost(post); appErr != nil {
		p.API.LogWarn("Unable to update bot post response status", "post_id", postID, "err", appErr.Error())
	}
}

// handleCardFollowUp records that the requester answered a declined card ("ask someone
// else" or "got it"), so the buttons stay hidden afterwards (added in this fork).
func (p *Plugin) handleCardFollowUp(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	req, err := GetCardFollowUpRequestPayloadFromJSON(r.Body)
	if err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to get card follow-up payload from JSON", err)
		return
	}
	if err = req.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate card follow-up payload.", err)
		return
	}

	postID := p.trustedBotPostID(req.PostID, userID)
	if postID == "" {
		p.handleErrorWithCode(w, http.StatusForbidden, "Not a card of this user", errors.New("untrusted card post"))
		return
	}

	post, appErr := p.API.GetPost(postID)
	if appErr != nil || post == nil {
		p.handleErrorWithCode(w, http.StatusNotFound, "Unable to get card post", errors.New("card post not found"))
		return
	}
	if cardType, _ := post.Props["cardType"].(string); cardType != CardTypeDeclined {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Only declined cards have follow-up buttons", errors.New("not a declined card"))
		return
	}
	// The first answer wins; a second request changes nothing.
	if answered, _ := post.Props[propFollowUp].(string); answered == "" {
		post.Props[propFollowUp] = req.Action
		if _, appErr = p.API.UpdatePost(post); appErr != nil {
			p.handleErrorWithCode(w, http.StatusInternalServerError, "Unable to update card post", appErr)
			return
		}
	}

	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write([]byte(`{"status":"OK"}`))
}

func (p *Plugin) handleLists(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	allListIssue, err := p.listManager.GetAllList(userID)
	if err != nil {
		msg := "Unable to get issues for user"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	if allListIssue != nil && len(allListIssue.My) > 0 && r.URL.Query().Get("reminder") == "true" && p.getReminderPreference(userID) {
		var lastReminderAt int64
		lastReminderAt, err = p.getLastReminderTimeForUser(userID)
		if err != nil {
			msg := "Unable to send reminder"
			p.API.LogError(msg, "err", err.Error())
			p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
			return
		}

		var timezone *time.Location
		offset, _ := strconv.Atoi(r.Header.Get("X-Timezone-Offset"))
		timezone = time.FixedZone("local", -60*offset)

		// Post reminder message if it's the next day and been more than an hour since the last post
		now := model.GetMillis()
		nt := time.Unix(now/1000, 0).In(timezone)
		lt := time.Unix(lastReminderAt/1000, 0).In(timezone)
		if nt.Sub(lt).Hours() >= 1 && (nt.Day() != lt.Day() || nt.Month() != lt.Month() || nt.Year() != lt.Year()) {
			p.postReminderCard(userID, allListIssue.My)
			p.trackDailySummary(userID)
			err = p.saveLastReminderTimeForUser(userID)
			if err != nil {
				p.API.LogError("Unable to save last reminder for user err=" + err.Error())
			}
		}
	}

	allListIssueJSON, err := json.Marshal(allListIssue)
	if err != nil {
		msg := "Unable marhsal all lists issues to json"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	_, err = w.Write(allListIssueJSON)
	if err != nil {
		p.API.LogError("Unable to write json response while listing issues err=" + err.Error())
	}
}

// postReminderCard sends the daily reminder as a card listing the user's own todos.
func (p *Plugin) postReminderCard(userID string, issues []*ExtendedIssue) {
	locale, userName := p.getUserLocaleAndName(userID)
	p.PostBotCardDM(userID, &CardNotification{
		CardType:      CardTypeReminder,
		HeaderMessage: translate(locale, "dm.daily_reminder_card", len(issues)),
		Tasks:         reminderTasks(userName, issues),
	})
}

// reminderTasks turns the user's own list into card tasks. A todo with a
// foreign user in the own list is one the user accepted from that user.
func reminderTasks(userName string, issues []*ExtendedIssue) []CardTask {
	tasks := make([]CardTask, 0, len(issues))
	for _, issue := range issues {
		if issue == nil {
			continue
		}
		task := CardTask{
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			TaskMeta:      issue.TaskMeta,
			Number:        issue.Number,
			Requester:     userName,
		}
		if issue.ForeignUser != "" {
			task.Requester = issue.ForeignUser
			task.Assignee = userName
		}
		tasks = append(tasks, task)
	}
	return tasks
}

func (p *Plugin) handleHistory(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	history, err := p.listManager.GetHistory(userID)
	if err != nil {
		msg := "Unable to get todo history for user"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	historyJSON, err := json.Marshal(history)
	if err != nil {
		msg := "Unable to marshal todo history to json"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	if _, err = w.Write(historyJSON); err != nil {
		p.API.LogError("Unable to write json response while listing history err=" + err.Error())
	}
}

func (p *Plugin) handleEdit(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	editRequest, err := GetEditIssuePayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get edit issue payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = editRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate edit issue payload.", err)
		return
	}

	var newMeta *TaskMeta
	if meta := editRequest.Meta(); meta != nil {
		normalized, metaErr := validMeta(*meta)
		if metaErr != nil {
			p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate edit issue payload.", metaErr)
			return
		}
		newMeta = &normalized
	}

	result, err := p.listManager.EditIssue(userID, editRequest.ID, editRequest.Message, editRequest.Description, newMeta)
	if err != nil {
		msg := "Unable to edit message"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}
	list := result.List
	foreignUserID := result.ForeignUserID

	p.trackEditIssue(userID)
	p.sendRefreshEvent(userID, []string{list, MyListKey, InListKey, OutListKey})

	unchanged := editRequest.Message == result.OldMessage &&
		editRequest.Description == result.OldDescription &&
		result.Meta == result.OldMeta

	if foreignUserID != "" {
		var lists []string
		if list == OutListKey {
			lists = []string{MyListKey, InListKey}
		} else {
			lists = []string{OutListKey}
		}
		p.sendRefreshEvent(foreignUserID, lists)

		// Saving without any change must not notify the other party.
		if unchanged {
			return
		}

		userName := p.listManager.GetUserName(userID)
		foreignName := p.listManager.GetUserName(foreignUserID)
		requester, assignee := foreignName, userName
		if list == OutListKey {
			requester, assignee = userName, foreignName
		}
		headerMessage := p.localizeForUser(foreignUserID, "dm.edited_todo_card", userName)
		p.PostBotCardDM(foreignUserID, &CardNotification{
			CardType:       CardTypeEdited,
			HeaderMessage:  headerMessage,
			Todo:           editRequest.Message,
			Description:    editRequest.Description,
			OldTodo:        result.OldMessage,
			OldDescription: result.OldDescription,
			PostPermalink:  result.PostPermalink,
			ActorName:      userName,
			Requester:      requester,
			Assignee:       assignee,
			Meta:           result.Meta,
			OldMeta:        result.OldMeta,
			Number:         result.Number,
		})
	}
}

func (p *Plugin) handleChangeAssignment(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	changeRequest, err := GetChangeAssignmentPayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get change request payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = changeRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate change request payload.", err)
		return
	}

	receiver, appErr := p.API.GetUserByUsername(changeRequest.SendTo)
	if appErr != nil {
		msg := "username not valid"
		p.API.LogError(msg, "err", appErr.Error())
		p.handleErrorWithCode(w, http.StatusNotFound, msg, appErr)
		return
	}

	if receiver.Id != userID {
		allowed, prefErr := p.getAllowIncomingTaskRequestsPreference(receiver.Id)
		if prefErr != nil {
			p.API.LogError("Error when getting allow incoming task request preference, err=", prefErr)
			allowed = true
		}
		if !allowed {
			p.PostBotCardDM(userID, &CardNotification{
				CardType:      CardTypeBlocked,
				HeaderMessage: translate(p.getUserLocale(userID), "command.send.blocked", receiver.Username),
				Requester:     p.listManager.GetUserName(userID),
				Assignee:      receiver.Username,
			})
			p.handleErrorWithCode(w, http.StatusForbidden, "The receiver does not accept task requests", errors.New("incoming task requests are blocked"))
			return
		}
	}

	issue, oldOwner, receiverIssueID, oldBotPostID, err := p.listManager.ChangeAssignment(changeRequest.ID, userID, receiver.Id)
	if err != nil {
		msg := "Unable to change the assignment of an issue"
		p.API.LogWarn(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	p.trackChangeAssignment(userID)

	p.sendRefreshEvent(userID, []string{MyListKey, OutListKey})

	userName := p.listManager.GetUserName(userID)
	if receiver.Id != userID && issue != nil {
		p.sendRefreshEvent(receiver.Id, []string{InListKey})
		receiverMessage := p.localizeForUser(receiver.Id, "dm.received_new_todo", userName)
		targetIssueID := receiverIssueID
		if targetIssueID == "" {
			targetIssueID = changeRequest.ID
		}
		botPost := p.PostBotCustomDM(receiver.Id, receiverMessage, issue.Message, issue.Description, issue.PostPermalink, targetIssueID, userName, receiver.Username, issue.TaskMeta, issue.Number)
		if botPost != nil {
			_ = p.listManager.SetIssueBotPostID(targetIssueID, botPost.Id)
		}
	}
	if oldOwner != "" && issue != nil {
		// The old assignee's request card must not keep its accept / decline buttons.
		p.updateBotPostResponseStatus(oldBotPostID, statusDeleted)
		p.sendRefreshEvent(oldOwner, []string{InListKey, MyListKey})
		oldOwnerHeader := p.localizeForUser(oldOwner, "dm.removed_from_todo_card", userName)
		p.PostBotCardDM(oldOwner, &CardNotification{
			CardType:      CardTypeDeleted,
			HeaderMessage: oldOwnerHeader,
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			Meta:          issue.TaskMeta,
			Number:        issue.Number,
			ActorName:     userName,
			Requester:     userName,
			Assignee:      p.listManager.GetUserName(oldOwner),
		})
	}
}

func (p *Plugin) handleAccept(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	executorLocale := p.getUserLocale(userID)

	acceptRequest, err := GetAcceptRequestPayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get accept request payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = acceptRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate accept request payload.", err)
		return
	}

	acceptedIssue, sender, _, err := p.listManager.AcceptIssue(userID, acceptRequest.ID)
	if err != nil {
		msg := "Unable to accept issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	botPostID := p.trustedBotPostID(acceptRequest.PostID, userID)
	if botPostID == "" && acceptedIssue != nil {
		botPostID = acceptedIssue.BotPostID
	}
	p.updateBotPostResponseStatus(botPostID, statusAccepted)

	p.trackAcceptIssue(userID)

	userName := p.listManager.GetUserName(userID)
	senderName := ""
	if sender != "" {
		senderName = p.listManager.GetUserName(sender)
	}
	if acceptedIssue != nil && acceptedIssue.PostID != "" {
		replyMessage := translate(executorLocale, threadAcceptedTodoKey, userName)
		if replyMessage == threadAcceptedTodoKey {
			if executorLocale == localeJA {
				replyMessage = fmt.Sprintf("%s がこのTodoを自分のリストに追加しました", userName)
			} else {
				replyMessage = fmt.Sprintf("%s accepted this Todo", userName)
			}
		}
		p.postReplyIfNeeded(acceptedIssue.PostID, executorLocale, &CardNotification{
			CardType:      CardTypeAccepted,
			HeaderMessage: replyMessage,
			Todo:          acceptedIssue.Message,
			Description:   acceptedIssue.Description,
			PostPermalink: acceptedIssue.PostPermalink,
			Meta:          acceptedIssue.TaskMeta,
			Number:        acceptedIssue.Number,
			ActorName:     userName,
			Requester:     senderName,
			Assignee:      userName,
		})
	}

	p.sendRefreshEvent(userID, []string{MyListKey, InListKey})
	if sender != "" && acceptedIssue != nil {
		p.sendRefreshEvent(sender, []string{OutListKey})

		senderMessage := p.localizeForUser(sender, "dm.accepted_todo", userName)
		p.PostBotCardDM(sender, &CardNotification{
			CardType:      CardTypeAccepted,
			HeaderMessage: senderMessage,
			Todo:          acceptedIssue.Message,
			Description:   acceptedIssue.Description,
			PostPermalink: acceptedIssue.PostPermalink,
			Meta:          acceptedIssue.TaskMeta,
			Number:        acceptedIssue.Number,
			ActorName:     userName,
			Requester:     senderName,
			Assignee:      userName,
		})
	}
}

func (p *Plugin) handleDecline(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	executorLocale := p.getUserLocale(userID)

	declineRequest, err := GetDeclineRequestPayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get decline request payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = declineRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate decline request payload.", err)
		return
	}

	issue, foreignID, isSender, listToUpdate, err := p.listManager.RemoveIssue(userID, declineRequest.ID)
	if err != nil {
		msg := "Unable to decline issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	botPostID := p.trustedBotPostID(declineRequest.PostID, userID)
	if botPostID == "" && issue != nil {
		botPostID = issue.BotPostID
	}
	p.updateBotPostResponseStatus(botPostID, statusDeclined)

	p.sendRefreshEvent(userID, []string{listToUpdate, InListKey, MyListKey})
	p.trackRemoveIssue(userID)

	userName := p.listManager.GetUserName(userID)
	requester, assignee := p.requestRelation(userID, foreignID, !isSender)
	if issue != nil && issue.PostID != "" {
		replyMessage := translate(executorLocale, threadDeclinedTodoKey, userName)
		if replyMessage == threadDeclinedTodoKey {
			if executorLocale == localeJA {
				replyMessage = fmt.Sprintf("%s がこのTodoをお断りしました", userName)
			} else {
				replyMessage = fmt.Sprintf("%s declined this Todo", userName)
			}
		}
		p.postReplyIfNeeded(issue.PostID, executorLocale, &CardNotification{
			CardType:      CardTypeDeclined,
			HeaderMessage: replyMessage,
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			Meta:          issue.TaskMeta,
			Number:        issue.Number,
			ActorName:     userName,
			Requester:     requester,
			Assignee:      assignee,
		})
	}

	if foreignID != "" && issue != nil {
		p.sendRefreshEvent(foreignID, []string{OutListKey})
		headerMessage := p.localizeForUser(foreignID, "dm.declined_todo_card", userName)
		p.PostBotCardDM(foreignID, &CardNotification{
			CardType:      CardTypeDeclined,
			HeaderMessage: headerMessage,
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			Meta:          issue.TaskMeta,
			Number:        issue.Number,
			ActorName:     userName,
			Requester:     requester,
			Assignee:      assignee,
		})
	}
}

func (p *Plugin) handleComplete(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	executorLocale := p.getUserLocale(userID)

	completeRequest, err := GetCompleteIssuePayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get complete issue request payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = completeRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate complete issue request payload.", err)
		return
	}

	issue, foreignID, listToUpdate, err := p.listManager.CompleteIssue(userID, completeRequest.ID)
	if err != nil {
		msg := "Unable to complete issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	if issue != nil && issue.BotPostID != "" {
		p.updateBotPostResponseStatus(issue.BotPostID, statusCompleted)
	}

	p.sendRefreshEvent(userID, []string{listToUpdate, MyListKey, InListKey})

	p.trackCompleteIssue(userID)

	userName := p.listManager.GetUserName(userID)
	requester, assignee := p.requestRelation(userID, foreignID, listToUpdate == OutListKey)
	if issue != nil {
		p.postReplyIfNeeded(issue.PostID, executorLocale, &CardNotification{
			CardType:      CardTypeCompleted,
			HeaderMessage: translate(executorLocale, "thread.completed_todo", userName),
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			Meta:          issue.TaskMeta,
			Number:        issue.Number,
			ActorName:     userName,
			Requester:     requester,
			Assignee:      assignee,
		})
	}

	if foreignID == "" || issue == nil {
		return
	}

	p.sendRefreshEvent(foreignID, []string{OutListKey, InListKey, MyListKey})

	// The requester completing the todo and the assignee completing it need different wording.
	headerKey := "dm.completed_todo_card"
	if listToUpdate == OutListKey {
		headerKey = "dm.completed_todo_by_requester_card"
	}
	headerMessage := p.localizeForUser(foreignID, headerKey, userName)
	card := &CardNotification{
		CardType:      CardTypeCompleted,
		HeaderMessage: headerMessage,
		Todo:          issue.Message,
		Description:   issue.Description,
		PostPermalink: issue.PostPermalink,
		Meta:          issue.TaskMeta,
		Number:        issue.Number,
		ActorName:     userName,
		Requester:     requester,
		Assignee:      assignee,
	}
	if listToUpdate == OutListKey {
		p.PostBotCardDM(foreignID, card)
		return
	}
	p.listManager.RecordNoticePost(userID, issue.ID, p.postRequesterNotice(foreignID, issue.NoticePostID, card))
}

func (p *Plugin) handleRemove(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")
	executorLocale := p.getUserLocale(userID)

	removeRequest, err := GetRemoveIssuePayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get remove issue request payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = removeRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate remove issue request payload.", err)
		return
	}

	issue, foreignID, isSender, listToUpdate, err := p.listManager.RemoveIssue(userID, removeRequest.ID)
	if err != nil {
		msg := "Unable to remove issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	// isSender is true when the other party sent the todo to the user. Removing an accepted todo
	// is a normal deletion, not a decline.
	declined := isSender && (issue == nil || !issue.Accepted)

	botPostID := p.trustedBotPostID(removeRequest.PostID, userID)
	if botPostID == "" && issue != nil {
		botPostID = issue.BotPostID
	}
	if declined {
		p.updateBotPostResponseStatus(botPostID, statusDeclined)
	} else {
		p.updateBotPostResponseStatus(botPostID, statusDeleted)
	}

	p.sendRefreshEvent(userID, []string{listToUpdate, MyListKey, InListKey, OutListKey})

	p.trackRemoveIssue(userID)

	userName := p.listManager.GetUserName(userID)
	requester, assignee := p.requestRelation(userID, foreignID, !isSender)
	if issue != nil {
		replyCardType := CardTypeDeleted
		replyKey := "thread.removed_todo"
		if declined {
			replyCardType = CardTypeDeclined
			replyKey = threadDeclinedTodoKey
		}
		replyMessage := translate(executorLocale, replyKey, userName)
		if replyMessage == threadDeclinedTodoKey {
			if executorLocale == localeJA {
				replyMessage = fmt.Sprintf("%s がこのTodoをお断りしました", userName)
			} else {
				replyMessage = fmt.Sprintf("%s declined this Todo", userName)
			}
		}
		p.postReplyIfNeeded(issue.PostID, executorLocale, &CardNotification{
			CardType:      replyCardType,
			HeaderMessage: replyMessage,
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			Meta:          issue.TaskMeta,
			Number:        issue.Number,
			ActorName:     userName,
			Requester:     requester,
			Assignee:      assignee,
		})
	}

	if foreignID == "" || issue == nil {
		return
	}

	list := InListKey
	cardType := CardTypeDeleted
	headerKey := "dm.deleted_todo_card"
	// The requester reading about the assignee's deletion needs different wording (added in this fork).
	if isSender {
		headerKey = "dm.deleted_todo_by_assignee_card"
	}
	if declined {
		list = OutListKey
		cardType = CardTypeDeclined
		headerKey = "dm.declined_todo_card"
	}

	p.sendRefreshEvent(foreignID, []string{list})

	headerMessage := p.localizeForUser(foreignID, headerKey, userName)
	card := &CardNotification{
		CardType:      cardType,
		HeaderMessage: headerMessage,
		Todo:          issue.Message,
		Description:   issue.Description,
		PostPermalink: issue.PostPermalink,
		Meta:          issue.TaskMeta,
		Number:        issue.Number,
		ActorName:     userName,
		Requester:     requester,
		Assignee:      assignee,
	}
	// Only the assignee of an accepted todo can reopen it, so only that notice starts a thread.
	if !isSender || declined {
		p.PostBotCardDM(foreignID, card)
		return
	}
	p.listManager.RecordNoticePost(userID, removeRequest.ID, p.postRequesterNotice(foreignID, issue.NoticePostID, card))
}

func (p *Plugin) handleBump(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	bumpRequest, err := GetBumpIssuePayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get bump issue request payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = bumpRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate bump request payload.", err)
		return
	}

	todo, foreignUser, _, err := p.listManager.BumpIssue(userID, bumpRequest.ID)
	if err != nil {
		msg := "Unable to bump issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.trackBumpIssue(userID)

	if foreignUser == "" || todo == nil {
		return
	}

	p.sendRefreshEvent(foreignUser, []string{InListKey})

	userName := p.listManager.GetUserName(userID)
	message := p.localizeForUser(foreignUser, "dm.bumped_todo", userName)
	p.PostBotCardDM(foreignUser, &CardNotification{
		CardType:      CardTypeBumped,
		HeaderMessage: message,
		Todo:          todo.Message,
		Description:   todo.Description,
		PostPermalink: todo.PostPermalink,
		Meta:          todo.TaskMeta,
		Number:        todo.Number,
		ActorName:     userName,
		Requester:     userName,
		Assignee:      p.listManager.GetUserName(foreignUser),
	})
}

func (p *Plugin) handleHelp(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("Mattermost-User-ID")

	helpRequest, err := GetHelpIssuePayloadFromJSON(r.Body)
	if err != nil {
		msg := "Unable to get help issue payload from JSON"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, err)
		return
	}

	if err = helpRequest.IsValid(); err != nil {
		p.handleErrorWithCode(w, http.StatusBadRequest, "Unable to validate help request payload.", err)
		return
	}

	issue, requesterID, err := p.listManager.GetIssueForHelp(userID, helpRequest.ID)
	if err != nil || issue == nil || requesterID == "" {
		msg := "Unable to get issue for help request"
		p.API.LogError(msg, "err", fmt.Sprintf("%v", err))
		p.handleErrorWithCode(w, http.StatusBadRequest, msg, errors.New(msg))
		return
	}

	userName := p.listManager.GetUserName(userID)
	headerMessage := p.localizeForUser(requesterID, "dm.help_todo_card", userName)
	p.PostBotCardDM(requesterID, &CardNotification{
		CardType:      CardTypeHelp,
		HeaderMessage: headerMessage,
		Todo:          issue.Message,
		Description:   issue.Description,
		PostPermalink: issue.PostPermalink,
		Meta:          issue.TaskMeta,
		Number:        issue.Number,
		ActorName:     userName,
		Requester:     p.listManager.GetUserName(requesterID),
		Assignee:      userName,
	})
}

// API endpoint to retrieve plugin configurations
func (p *Plugin) handleConfig(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Invalid request method", http.StatusMethodNotAllowed)
		return
	}

	if cfg := p.getConfiguration(); cfg != nil {
		// retrieve client only configurations
		configJSON, err := json.Marshal(cfg.clientConfig())
		if err != nil {
			msg := "Unable to marshal plugin configuration to json"
			p.API.LogError(msg, "err", err.Error())
			p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
			return
		}

		_, err = w.Write(configJSON)
		if err != nil {
			p.API.LogError("Unable to write json response err=" + err.Error())
		}
	}
}

func (p *Plugin) sendRefreshEvent(userID string, lists []string) {
	p.API.PublishWebSocketEvent(
		WSEventRefresh,
		map[string]interface{}{"lists": lists},
		&model.WebsocketBroadcast{UserId: userID},
	)
}

// Publish a WebSocket event to update the client config of the plugin on the webapp end.
func (p *Plugin) sendConfigUpdateEvent() {
	p.API.PublishWebSocketEvent(
		WSEventConfigUpdate,
		p.getConfiguration().clientConfig(),
		&model.WebsocketBroadcast{},
	)
}

func (p *Plugin) handleErrorWithCode(w http.ResponseWriter, code int, errTitle string, err error) {
	w.WriteHeader(code)
	b, _ := json.Marshal(struct {
		Error   string `json:"error"`
		Details string `json:"details"`
	}{
		Error:   errTitle,
		Details: err.Error(),
	})
	_, _ = w.Write(b)
}
