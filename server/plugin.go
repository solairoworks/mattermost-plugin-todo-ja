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
)

// ListManager represents the logic on the lists
type ListManager interface {
	// AddIssue adds a todo to userID's myList with the message
	AddIssue(userID, message, postPermalink, description, postID string) (*Issue, error)
	// SendIssue sends the todo with the message from senderID to receiverID and returns the receiver's issueID
	SendIssue(senderID, receiverID, message, postPermalink, description, postID string) (string, error)
	// GetIssueList gets the todos on listID for userID
	GetIssueList(userID, listID string) ([]*ExtendedIssue, error)
	// GetAllList get all issues
	GetAllList(userID string) (*ListsIssue, error)
	// CompleteIssue completes the todo issueID for userID, and returns the issue and the foreign ID if any
	CompleteIssue(userID, issueID string) (issue *Issue, foreignID string, listToUpdate string, err error)
	// AcceptIssue moves one the todo issueID of userID from inbox to myList, and returns the issue, foreignUserID, and foreignIssueID if any
	AcceptIssue(userID, issueID string) (acceptedIssue *Issue, foreignUserID string, foreignIssueID string, err error)
	// RemoveIssue removes the todo issueID for userID and returns the issue, the foreign ID if any and whether the user sent the todo to someone else
	RemoveIssue(userID, issueID string) (issue *Issue, foreignID string, isSender bool, listToUpdate string, err error)
	// PopIssue the first element of myList for userID and returns the issue and the foreign ID if any
	PopIssue(userID string) (issue *Issue, foreignID string, err error)
	// BumpIssue moves a issueID sent by userID to the top of its receiver inbox list
	BumpIssue(userID string, issueID string) (todo *Issue, receiver string, foreignIssueID string, err error)
	// EditIssue updates the message on an issue
	EditIssue(userID string, issueID string, newMessage string, newDescription string) (foreignUserID string, list string, oldMessage string, err error)
	// ChangeAssignment updates an issue to assign a different person
	ChangeAssignment(issueID string, userID string, sendTo string) (issue *Issue, oldOwner string, err error)
	// GetUserName returns the readable username from userID
	GetUserName(userID string) string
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

	p.listManager = NewListManager(p.API)

	p.initializeAPI()

	p.telemetryClient, err = telemetry.NewRudderClient()
	if err != nil {
		p.API.LogWarn("telemetry client not started", "error", err.Error())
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
	p.router.HandleFunc("/remove", p.checkAuth(p.handleRemove)).Methods(http.MethodPost)
	p.router.HandleFunc("/complete", p.checkAuth(p.handleComplete)).Methods(http.MethodPost)
	p.router.HandleFunc("/accept", p.checkAuth(p.handleAccept)).Methods(http.MethodPost)
	p.router.HandleFunc("/bump", p.checkAuth(p.handleBump)).Methods(http.MethodPost)
	p.router.HandleFunc("/telemetry", p.checkAuth(p.handleTelemetry)).Methods(http.MethodPost)
	p.router.HandleFunc("/config", p.checkAuth(p.handleConfig)).Methods(http.MethodGet)
	p.router.HandleFunc("/edit", p.checkAuth(p.handleEdit)).Methods(http.MethodPut)
	p.router.HandleFunc("/change_assignment", p.checkAuth(p.handleChangeAssignment)).Methods(http.MethodPost)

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

	senderName := p.listManager.GetUserName(userID)

	if addRequest.SendTo == "" {
		_, err = p.listManager.AddIssue(userID, addRequest.Message, addRequest.PostPermalink, addRequest.Description, addRequest.PostID)
		if err != nil {
			p.API.LogError(ErrorMsgAddIssue, "err", err.Error())
			p.handleErrorWithCode(w, http.StatusInternalServerError, ErrorMsgAddIssue, err)
			return
		}

		p.trackAddIssue(userID, sourceWebapp, addRequest.PostID != "")

		p.sendRefreshEvent(userID, []string{MyListKey})

		replyMessage := translate(executorLocale, "thread.attached_todo", senderName)
		p.postReplyIfNeeded(addRequest.PostID, replyMessage, addRequest.Message, addRequest.PostPermalink, executorLocale)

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
		_, err = p.listManager.AddIssue(userID, addRequest.Message, addRequest.PostPermalink, addRequest.Description, addRequest.PostID)
		if err != nil {
			p.API.LogError(ErrorMsgAddIssue, "err", err.Error())
			p.handleErrorWithCode(w, http.StatusInternalServerError, ErrorMsgAddIssue, err)
			return
		}

		p.trackAddIssue(userID, sourceWebapp, addRequest.PostID != "")

		p.sendRefreshEvent(userID, []string{MyListKey})

		replyMessage := translate(executorLocale, "thread.attached_todo", senderName)
		p.postReplyIfNeeded(addRequest.PostID, replyMessage, addRequest.Message, addRequest.PostPermalink, executorLocale)
		return
	}

	receiverAllowIncomingTaskRequestsPreference, err := p.getAllowIncomingTaskRequestsPreference(receiver.Id)
	if err != nil {
		p.API.LogError("Error when getting allow incoming task request preference, err=", err)
		receiverAllowIncomingTaskRequestsPreference = true
	}
	if !receiverAllowIncomingTaskRequestsPreference {
		replyMessage := translate(executorLocale, "command.send.blocked", receiver.Username)
		p.PostBotDM(userID, replyMessage)
		return
	}

	issueID, err := p.listManager.SendIssue(userID, receiver.Id, addRequest.Message, addRequest.PostPermalink, addRequest.Description, addRequest.PostID)
	if err != nil {
		msg := "Unable to send issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.trackSendIssue(userID, sourceWebapp, addRequest.PostID != "")

	p.sendRefreshEvent(userID, []string{OutListKey})
	p.sendRefreshEvent(receiver.Id, []string{InListKey})

	receiverMessage := p.localizeForUser(receiver.Id, "dm.received_new_todo", senderName)
	p.PostBotCustomDM(receiver.Id, receiverMessage, addRequest.Message, addRequest.Description, addRequest.PostPermalink, issueID)

	replyMessage := translate(executorLocale, "thread.sent_todo", senderName, addRequest.SendTo)
	p.postReplyIfNeeded(addRequest.PostID, replyMessage, addRequest.Message, addRequest.PostPermalink, executorLocale)
}

func (p *Plugin) postReplyIfNeeded(postID, message, todo, postPermalink, locale string) {
	if postID != "" {
		err := p.ReplyPostBot(postID, message, todo, postPermalink, locale)
		if err != nil {
			p.API.LogError(err.Error())
		}
	}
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
			userLocale := p.getUserLocale(userID)
			p.PostBotDM(userID, translate(userLocale, "dm.daily_reminder", issuesListToString(allListIssue.My, userLocale)))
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

	foreignUserID, list, oldMessage, err := p.listManager.EditIssue(userID, editRequest.ID, editRequest.Message, editRequest.Description)
	if err != nil {
		msg := "Unable to edit message"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.trackEditIssue(userID)
	p.sendRefreshEvent(userID, []string{list})

	if foreignUserID != "" {
		var lists []string
		if list == OutListKey {
			lists = []string{MyListKey, InListKey}
		} else {
			lists = []string{OutListKey}
		}
		p.sendRefreshEvent(foreignUserID, lists)

		userName := p.listManager.GetUserName(userID)
		message := p.localizeForUser(foreignUserID, "dm.modified_todo", userName, oldMessage, editRequest.Message)
		p.PostBotDM(foreignUserID, message)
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

	issue, oldOwner, err := p.listManager.ChangeAssignment(changeRequest.ID, userID, receiver.Id)
	if err != nil {
		msg := "Unable to change the assignment of an issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.trackChangeAssignment(userID)

	p.sendRefreshEvent(userID, []string{MyListKey, OutListKey})

	userName := p.listManager.GetUserName(userID)
	if receiver.Id != userID {
		p.sendRefreshEvent(receiver.Id, []string{InListKey})
		receiverMessage := p.localizeForUser(receiver.Id, "dm.received_new_todo", userName)
		p.PostBotCustomDM(receiver.Id, receiverMessage, issue.Message, issue.Description, issue.PostPermalink, changeRequest.ID)
	}
	if oldOwner != "" {
		p.sendRefreshEvent(oldOwner, []string{InListKey, MyListKey})
		oldOwnerMessage := p.localizeForUser(oldOwner, "dm.removed_from_todo", userName, issue.Message)
		p.PostBotDM(oldOwner, oldOwnerMessage)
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

	acceptedIssue, sender, senderIssueID, err := p.listManager.AcceptIssue(userID, acceptRequest.ID)
	if err != nil {
		msg := "Unable to accept issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.updateBotPostResponseStatus(acceptRequest.PostID, "accepted")

	p.trackAcceptIssue(userID)

	userName := p.listManager.GetUserName(userID)
	if acceptedIssue != nil && acceptedIssue.PostID != "" {
		replyMessage := translate(executorLocale, threadAcceptedTodoKey, userName)
		if replyMessage == threadAcceptedTodoKey {
			if executorLocale == localeJA {
				replyMessage = fmt.Sprintf("%s がこのTodoを自分のリストに追加しました", userName)
			} else {
				replyMessage = fmt.Sprintf("%s accepted this Todo", userName)
			}
		}
		p.postReplyIfNeeded(acceptedIssue.PostID, replyMessage, acceptedIssue.Message, acceptedIssue.PostPermalink, executorLocale)
	}

	p.sendRefreshEvent(userID, []string{MyListKey, InListKey})
	if sender != "" {
		p.sendRefreshEvent(sender, []string{OutListKey})

		senderMessage := p.localizeForUser(sender, "dm.accepted_todo", userName)
		todoText := ""
		descriptionText := ""
		postPermalink := ""
		if acceptedIssue != nil {
			todoText = acceptedIssue.Message
			descriptionText = acceptedIssue.Description
			postPermalink = acceptedIssue.PostPermalink
		}
		p.PostBotCustomDM(sender, senderMessage, todoText, descriptionText, postPermalink, senderIssueID)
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

	p.sendRefreshEvent(userID, []string{listToUpdate})

	p.trackCompleteIssue(userID)

	userName := p.listManager.GetUserName(userID)
	if issue != nil {
		replyMessage := translate(executorLocale, "thread.completed_todo", userName)
		p.postReplyIfNeeded(issue.PostID, replyMessage, issue.Message, issue.PostPermalink, executorLocale)
	}

	if foreignID == "" {
		return
	}

	p.sendRefreshEvent(foreignID, []string{OutListKey})

	foreignLocale := p.getUserLocale(foreignID)
	if issue != nil && issue.PostPermalink != "" {
		permalinkLabel := translate(foreignLocale, "common.permalink")
		issue.Message = fmt.Sprintf("%s\n[%s](%s)", issue.Message, permalinkLabel, issue.PostPermalink)
	}

	issueMessage := ""
	if issue != nil {
		issueMessage = issue.Message
	}
	message := translate(foreignLocale, "dm.completed_todo", userName, issueMessage)
	p.PostBotDM(foreignID, message)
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

	if isSender {
		p.updateBotPostResponseStatus(removeRequest.PostID, "declined")
	}

	p.sendRefreshEvent(userID, []string{listToUpdate})

	p.trackRemoveIssue(userID)

	userName := p.listManager.GetUserName(userID)
	if issue != nil {
		replyKey := "thread.removed_todo"
		if isSender {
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
		p.postReplyIfNeeded(issue.PostID, replyMessage, issue.Message, issue.PostPermalink, executorLocale)
	}

	if foreignID == "" {
		return
	}

	foreignLocale := p.getUserLocale(foreignID)
	list := InListKey

	issueMessage := ""
	if issue != nil {
		issueMessage = issue.Message
	}

	message := translate(foreignLocale, "dm.removed_received_todo", userName, issueMessage)
	if isSender {
		message = translate(foreignLocale, "dm.declined_sent_todo", userName, issueMessage)
		list = OutListKey
	}

	if issue != nil && issue.PostPermalink != "" {
		permalinkLabel := translate(foreignLocale, "common.permalink")
		message = fmt.Sprintf("%s\n[%s](%s)", message, permalinkLabel, issue.PostPermalink)
	}

	p.sendRefreshEvent(foreignID, []string{list})

	p.PostBotDM(foreignID, message)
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

	todo, foreignUser, foreignIssueID, err := p.listManager.BumpIssue(userID, bumpRequest.ID)
	if err != nil {
		msg := "Unable to bump issue"
		p.API.LogError(msg, "err", err.Error())
		p.handleErrorWithCode(w, http.StatusInternalServerError, msg, err)
		return
	}

	p.trackBumpIssue(userID)

	if foreignUser == "" {
		return
	}

	p.sendRefreshEvent(foreignUser, []string{InListKey})

	userName := p.listManager.GetUserName(userID)
	message := p.localizeForUser(foreignUser, "dm.bumped_todo", userName)
	p.PostBotCustomDM(foreignUser, message, todo.Message, todo.Description, todo.PostPermalink, foreignIssueID)
}

// API endpoint to retrieve plugin configurations
func (p *Plugin) handleConfig(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Invalid request method", http.StatusMethodNotAllowed)
		return
	}

	if p.configuration != nil {
		// retrieve client only configurations
		clientConfig := struct {
			HideTeamSidebar bool `json:"hide_team_sidebar"`
		}{
			HideTeamSidebar: p.configuration.HideTeamSidebar,
		}

		configJSON, err := json.Marshal(clientConfig)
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
	clientConfigMap := map[string]interface{}{
		"hide_team_sidebar": p.configuration.HideTeamSidebar,
	}

	p.API.PublishWebSocketEvent(
		WSEventConfigUpdate,
		clientConfigMap,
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
