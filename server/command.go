package main

import (
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin"
)

const (
	MyFlag  = "my"
	InFlag  = "in"
	OutFlag = "out"
)

func getHelp(locale string) string {
	return translate(locale, "command.help.text")
}

func getSummarySetting(locale string, flag bool) string {
	if flag {
		return translate(locale, "command.settings.summary.on")
	}
	return translate(locale, "command.settings.summary.off")
}

func getAllowIncomingTaskRequestsSetting(locale string, flag bool) string {
	if flag {
		return translate(locale, "command.settings.incoming.on")
	}
	return translate(locale, "command.settings.incoming.off")
}

func getAllSettings(locale string, summaryFlag, blockIncomingFlag bool) string {
	return translate(
		locale,
		"command.settings.all",
		getSummarySetting(locale, summaryFlag),
		getAllowIncomingTaskRequestsSetting(locale, blockIncomingFlag),
	)
}

func (p *Plugin) getCommand() *model.Command {
	locale := p.getDefaultLocale()
	return &model.Command{
		Trigger:          "todo",
		DisplayName:      "Todo Bot",
		Description:      translate(locale, "command.root.description"),
		AutoComplete:     true,
		AutoCompleteDesc: translate(locale, "command.root.autocomplete_desc"),
		AutoCompleteHint: translate(locale, "command.root.autocomplete_hint"),
		AutocompleteData: p.getAutocompleteData(locale),
	}
}

func (p *Plugin) postCommandResponse(args *model.CommandArgs, text string) {
	post := &model.Post{
		UserId:    p.BotUserID,
		ChannelId: args.ChannelId,
		Message:   text,
	}
	_ = p.API.SendEphemeralPost(args.UserId, post)
}

// ExecuteCommand executes a given command and returns a command response.
func (p *Plugin) ExecuteCommand(_ *plugin.Context, args *model.CommandArgs) (*model.CommandResponse, *model.AppError) {
	locale := p.getUserLocale(args.UserId)

	spaceRegExp := regexp.MustCompile(`\s+`)
	trimmedArgs := spaceRegExp.ReplaceAllString(strings.TrimSpace(args.Command), " ")
	stringArgs := strings.Split(trimmedArgs, " ")
	lengthOfArgs := len(stringArgs)
	restOfArgs := []string{}

	var handler func([]string, *model.CommandArgs) (bool, error)
	if lengthOfArgs == 1 {
		handler = p.runListCommand
		p.trackCommand(args.UserId, "")
	} else {
		command := stringArgs[1]
		if lengthOfArgs > 2 {
			restOfArgs = stringArgs[2:]
		}
		switch command {
		case "add":
			handler = p.runAddCommand
		case "list":
			handler = p.runListCommand
		case "pop":
			handler = p.runPopCommand
		case "send":
			handler = p.runSendCommand
		case "status":
			handler = p.runStatusCommand
		case "settings":
			handler = p.runSettingsCommand
		default:
			if command == "help" {
				p.trackCommand(args.UserId, command)
			} else {
				p.trackCommand(args.UserId, "not found")
			}
			p.postCommandResponse(args, getHelp(locale))
			return &model.CommandResponse{}, nil
		}
		p.trackCommand(args.UserId, command)
	}
	isUserError, err := handler(restOfArgs, args)
	if err != nil {
		if isUserError {
			p.postCommandResponse(args, translate(locale, "command.error.user", err.Error()))
		} else {
			p.API.LogError(err.Error())
			p.postCommandResponse(args, translate(locale, "command.error.unknown"))
		}
	}

	return &model.CommandResponse{}, nil
}

func (p *Plugin) runSendCommand(args []string, extra *model.CommandArgs) (bool, error) {
	executorLocale := p.getUserLocale(extra.UserId)

	if len(args) < 2 {
		p.postCommandResponse(extra, translate(executorLocale, "command.send.missing_args", getHelp(executorLocale)))
		return false, nil
	}

	userName := args[0]
	if args[0][0] == '@' {
		userName = args[0][1:]
	}
	receiver, appErr := p.API.GetUserByUsername(userName)
	if appErr != nil {
		p.postCommandResponse(extra, translate(executorLocale, "command.send.invalid_user", getHelp(executorLocale)))
		return false, nil
	}

	if receiver.Id == extra.UserId {
		return p.runAddCommand(args[1:], extra)
	}

	receiverAllowIncomingTaskRequestsPreference, err := p.getAllowIncomingTaskRequestsPreference(receiver.Id)
	if err != nil {
		p.API.LogError("Error when getting allow incoming task request preference, err=", err)
		receiverAllowIncomingTaskRequestsPreference = true
	}
	if !receiverAllowIncomingTaskRequestsPreference {
		p.postCommandResponse(extra, translate(executorLocale, "command.send.blocked", userName))
		return false, nil
	}

	message := strings.Join(args[1:], " ")

	receiverIssueID, number, err := p.listManager.SendIssue(extra.UserId, receiver.Id, message, "", "", "", TaskMeta{})
	if err != nil {
		return false, err
	}

	p.trackSendIssue(extra.UserId, sourceCommand, false)

	p.sendRefreshEvent(extra.UserId, []string{OutListKey})
	p.sendRefreshEvent(receiver.Id, []string{InListKey})

	responseMessage := translate(executorLocale, "command.send.success", userName)

	senderName := p.listManager.GetUserName(extra.UserId)
	receiverMessage := p.localizeForUser(receiver.Id, "dm.received_new_todo", senderName)

	postPermalink := ""
	botPost := p.PostBotCustomDM(receiver.Id, receiverMessage, message, "", postPermalink, receiverIssueID, senderName, receiver.Username, TaskMeta{}, number)
	if botPost != nil {
		_ = p.listManager.SetIssueBotPostID(receiverIssueID, botPost.Id)
	}

	p.postCommandResponse(extra, responseMessage)
	return false, nil
}

func (p *Plugin) runAddCommand(args []string, extra *model.CommandArgs) (bool, error) {
	locale := p.getUserLocale(extra.UserId)
	message := strings.Join(args, " ")

	if message == "" {
		p.postCommandResponse(extra, translate(locale, "command.add.empty"))
		return false, nil
	}

	newIssue, err := p.listManager.AddIssue(extra.UserId, message, "", "", "", TaskMeta{})
	if err != nil {
		return false, err
	}

	p.trackAddIssue(extra.UserId, sourceCommand, false)

	p.sendRefreshEvent(extra.UserId, []string{MyListKey})

	responseMessage := translate(locale, "command.add.success")

	issues, err := p.listManager.GetIssueList(extra.UserId, MyListKey)
	if err != nil {
		p.API.LogError(err.Error())
		p.postCommandResponse(extra, responseMessage)
		return false, nil
	}

	// It's possible that database replication delay has resulted in the issue
	// list not containing the newly-added issue, so we check for that and
	// append the issue manually if necessary.
	var issueIncluded bool
	for _, issue := range issues {
		if newIssue.ID == issue.ID {
			issueIncluded = true
			break
		}
	}
	if !issueIncluded {
		issues = append(issues, &ExtendedIssue{
			Issue: *newIssue,
		})
	}

	responseMessage += translate(locale, "command.list.header.my")
	responseMessage += issuesListToString(issues, locale)
	p.postCommandResponse(extra, responseMessage)

	return false, nil
}

func (p *Plugin) runListCommand(args []string, extra *model.CommandArgs) (bool, error) {
	locale := p.getUserLocale(extra.UserId)
	listID := MyListKey
	responseMessage := strings.TrimLeft(translate(locale, "command.list.header.my"), " ")

	if len(args) > 0 {
		switch args[0] {
		case MyFlag:
		case InFlag:
			listID = InListKey
			responseMessage = translate(locale, "command.list.header.in")
		case OutFlag:
			listID = OutListKey
			responseMessage = translate(locale, "command.list.header.out")
		default:
			p.postCommandResponse(extra, getHelp(locale))
			return true, nil
		}
	}

	issues, err := p.listManager.GetIssueList(extra.UserId, listID)
	if err != nil {
		return false, err
	}

	p.sendRefreshEvent(extra.UserId, []string{MyListKey, OutListKey, InListKey})

	responseMessage += issuesListToString(issues, locale)
	p.postCommandResponse(extra, responseMessage)

	return false, nil
}

func (p *Plugin) runPopCommand(_ []string, extra *model.CommandArgs) (bool, error) {
	executorLocale := p.getUserLocale(extra.UserId)

	issue, foreignID, err := p.listManager.PopIssue(extra.UserId)
	if err != nil {
		if err.Error() == "cannot find issue" {
			p.postCommandResponse(extra, translate(executorLocale, "command.pop.empty"))
			return false, nil
		}
		return false, err
	}

	if issue != nil && issue.BotPostID != "" {
		p.updateBotPostResponseStatus(issue.BotPostID, statusCompleted)
	}

	userName := p.listManager.GetUserName(extra.UserId)

	if foreignID != "" && issue != nil {
		p.sendRefreshEvent(foreignID, []string{OutListKey})

		headerMessage := p.localizeForUser(foreignID, "dm.completed_todo_card", userName)
		card := &CardNotification{
			CardType:      CardTypeCompleted,
			HeaderMessage: headerMessage,
			Todo:          issue.Message,
			Description:   issue.Description,
			PostPermalink: issue.PostPermalink,
			Meta:          issue.TaskMeta,
			Number:        issue.Number,
			ActorName:     userName,
			Requester:     p.listManager.GetUserName(foreignID),
			Assignee:      userName,
		}
		// RecordNoticePost does nothing unless the user is the assignee of the popped todo.
		p.listManager.RecordNoticePost(extra.UserId, issue.ID, p.postRequesterNotice(foreignID, issue.NoticePostID, card))
	}

	p.sendRefreshEvent(extra.UserId, []string{MyListKey, InListKey})

	responseMessage := translate(executorLocale, "command.pop.success")

	if issue != nil {
		requester, assignee := p.requestRelation(extra.UserId, foreignID, false)
		p.postReplyIfNeeded(issue.PostID, executorLocale, &CardNotification{
			CardType:      CardTypeCompleted,
			HeaderMessage: translate(executorLocale, "thread.popped_todo", userName),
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

	issues, err := p.listManager.GetIssueList(extra.UserId, MyListKey)
	if err != nil {
		p.API.LogError(err.Error())
		p.postCommandResponse(extra, responseMessage)
		return false, nil
	}

	responseMessage += translate(executorLocale, "command.list.header.my")
	responseMessage += issuesListToString(issues, executorLocale)
	p.postCommandResponse(extra, responseMessage)

	return false, nil
}

func (p *Plugin) runSettingsCommand(args []string, extra *model.CommandArgs) (bool, error) {
	const (
		on  = "on"
		off = "off"
	)
	locale := p.getUserLocale(extra.UserId)

	if len(args) < 1 {
		currentSummarySetting := p.getReminderPreference(extra.UserId)
		currentAllowIncomingTaskRequestsSetting, err := p.getAllowIncomingTaskRequestsPreference(extra.UserId)
		if err != nil {
			p.API.LogError("Error when getting allow incoming task request preference, err=", err)
			currentAllowIncomingTaskRequestsSetting = true
		}
		p.postCommandResponse(extra, getAllSettings(locale, currentSummarySetting, currentAllowIncomingTaskRequestsSetting))
		return false, nil
	}

	switch args[0] {
	case "summary":
		if len(args) < 2 {
			currentSummarySetting := p.getReminderPreference(extra.UserId)
			p.postCommandResponse(extra, getSummarySetting(locale, currentSummarySetting))
			return false, nil
		}
		if len(args) > 2 {
			return true, errors.New(translate(locale, "command.settings.too_many_args"))
		}
		var responseMessage string
		var err error

		switch args[1] {
		case on:
			err = p.saveReminderPreference(extra.UserId, true)
			responseMessage = translate(locale, "command.settings.summary.saved_on")
		case off:
			err = p.saveReminderPreference(extra.UserId, false)
			responseMessage = translate(locale, "command.settings.summary.saved_off")
		default:
			responseMessage = translate(locale, "command.settings.summary.invalid")
			return true, errors.New(responseMessage)
		}

		if err != nil {
			responseMessage = translate(locale, "command.settings.summary.save_error")
			p.API.LogDebug("runSettingsCommand: error saving the reminder preference", "error", err.Error())
			return false, errors.New(responseMessage)
		}

		p.postCommandResponse(extra, responseMessage)

	case "allow_incoming_task_requests":
		if len(args) < 2 {
			currentAllowIncomingTaskRequestsSetting, err := p.getAllowIncomingTaskRequestsPreference(extra.UserId)
			if err != nil {
				p.API.LogError("unable to parse the allow incoming task requests preference, err=", err.Error())
				currentAllowIncomingTaskRequestsSetting = true
			}
			p.postCommandResponse(extra, getAllowIncomingTaskRequestsSetting(locale, currentAllowIncomingTaskRequestsSetting))
			return false, nil
		}
		if len(args) > 2 {
			return true, errors.New(translate(locale, "command.settings.too_many_args"))
		}
		var responseMessage string
		var err error

		switch args[1] {
		case on:
			err = p.saveAllowIncomingTaskRequestsPreference(extra.UserId, true)
			responseMessage = translate(locale, "command.settings.incoming.saved_on")
		case off:
			err = p.saveAllowIncomingTaskRequestsPreference(extra.UserId, false)
			responseMessage = translate(locale, "command.settings.incoming.saved_off")
		default:
			responseMessage = translate(locale, "command.settings.incoming.invalid")
			return true, errors.New(responseMessage)
		}

		if err != nil {
			responseMessage = translate(locale, "command.settings.incoming.save_error")
			p.API.LogDebug("runSettingsCommand: error saving the block_incoming preference", "error", err.Error())
			return false, errors.New(responseMessage)
		}

		p.postCommandResponse(extra, responseMessage)
	default:
		return true, fmt.Errorf("%s", translate(locale, "command.settings.unrecognized", args[0]))
	}
	return false, nil
}

func (p *Plugin) getAutocompleteData(locale string) *model.AutocompleteData {
	todo := model.NewAutocompleteData("todo", translate(locale, "command.root.autocomplete_hint"), translate(locale, "command.root.autocomplete_desc"))

	add := model.NewAutocompleteData("add", translate(locale, "command.add.hint"), translate(locale, "command.add.desc"))
	add.AddTextArgument(translate(locale, "command.add.arg_desc"), translate(locale, "command.add.arg_hint"), "")
	todo.AddCommand(add)

	list := model.NewAutocompleteData("list", translate(locale, "command.list.hint"), translate(locale, "command.list.desc"))
	items := []model.AutocompleteListItem{{
		HelpText: translate(locale, "command.list.in_help"),
		Hint:     translate(locale, "command.list.optional_hint"),
		Item:     "in",
	}, {
		HelpText: translate(locale, "command.list.out_help"),
		Hint:     translate(locale, "command.list.optional_hint"),
		Item:     "out",
	}}
	list.AddStaticListArgument(translate(locale, "command.list.arg_desc"), false, items)
	todo.AddCommand(list)

	pop := model.NewAutocompleteData("pop", "", translate(locale, "command.pop.desc"))
	todo.AddCommand(pop)

	send := model.NewAutocompleteData("send", translate(locale, "command.send.hint"), translate(locale, "command.send.desc"))
	send.AddTextArgument(translate(locale, "command.send.user_desc"), translate(locale, "command.send.user_hint"), "")
	send.AddTextArgument(translate(locale, "command.send.msg_desc"), translate(locale, "command.send.msg_hint"), "")
	todo.AddCommand(send)

	status := model.NewAutocompleteData("status", translate(locale, "command.status.hint"), translate(locale, "command.status.desc"))
	status.AddTextArgument(translate(locale, "command.status.user_desc"), translate(locale, "command.status.hint"), "")
	todo.AddCommand(status)

	settings := model.NewAutocompleteData("settings", translate(locale, "command.settings.hint"), translate(locale, "command.settings.desc"))
	summary := model.NewAutocompleteData("summary", translate(locale, "command.settings.summary.hint"), translate(locale, "command.settings.summary.desc"))
	summaryOn := model.NewAutocompleteData("on", "", translate(locale, "command.settings.summary.on_desc"))
	summaryOff := model.NewAutocompleteData("off", "", translate(locale, "command.settings.summary.off_desc"))
	summary.AddCommand(summaryOn)
	summary.AddCommand(summaryOff)

	allowIncomingTask := model.NewAutocompleteData("allow_incoming_task_requests", translate(locale, "command.settings.incoming.hint"), translate(locale, "command.settings.incoming.desc"))
	allowIncomingTaskOn := model.NewAutocompleteData("on", "", translate(locale, "command.settings.incoming.on_desc"))
	allowIncomingTaskOff := model.NewAutocompleteData("off", "", translate(locale, "command.settings.incoming.off_desc"))
	allowIncomingTask.AddCommand(allowIncomingTaskOn)
	allowIncomingTask.AddCommand(allowIncomingTaskOff)

	settings.AddCommand(summary)
	settings.AddCommand(allowIncomingTask)
	todo.AddCommand(settings)

	help := model.NewAutocompleteData("help", "", translate(locale, "command.help.desc"))
	todo.AddCommand(help)
	return todo
}
