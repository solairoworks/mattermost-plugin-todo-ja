package main

import (
	"fmt"
	"strings"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/pkg/errors"
)

const (
	CardTypeRequest   = "request"
	CardTypeAccepted  = "accepted"
	CardTypeDeclined  = "declined"
	CardTypeCompleted = "completed"
	CardTypeDeleted   = "deleted"
	CardTypeEdited    = "edited"
	CardTypeHelp      = "help"
	CardTypeBumped    = "bumped"
	CardTypeReminder  = "reminder"
	CardTypeBlocked   = "blocked"
	CardTypeReopened  = "reopened"
)

// CardTask is one todo shown in a card. Requester and Assignee are usernames;
// both are empty when the relation is unknown, and Assignee is empty for a
// todo the requester keeps for themselves.
type CardTask struct {
	Todo          string `json:"todo"`
	Description   string `json:"description,omitempty"`
	Requester     string `json:"requester,omitempty"`
	Assignee      string `json:"assignee,omitempty"`
	PostPermalink string `json:"postPermalink,omitempty"`
	// TaskMeta is the due date, due time and rank of the todo (added in this fork).
	TaskMeta
	// Number is shown as the task ID; 0 for a todo without one (added in this fork).
	Number int64 `json:"number,omitempty"`
}

// CardAssignee is one of the people a todo was sent to at once, with the number of their copy
// (added in this fork).
type CardAssignee struct {
	Username string `json:"username"`
	Number   int64  `json:"number,omitempty"`
}

// CardNotification represents structured data for a card-style Bot post.
type CardNotification struct {
	CardType       string
	HeaderMessage  string
	Todo           string
	Description    string
	OldTodo        string
	OldDescription string
	PostPermalink  string
	IssueID        string
	ActorName      string
	// Requester and Assignee are the usernames of who asked whom (added in this fork).
	Requester string
	Assignee  string
	// Tasks lists the todos of a reminder card (added in this fork).
	Tasks []CardTask
	// Meta is the due date, due time and rank of the todo; OldMeta is the value before an
	// edit (added in this fork).
	Meta    TaskMeta
	OldMeta TaskMeta
	// Number is shown as the task ID; 0 for a todo without one (added in this fork).
	Number int64
	// Assignees lists the receivers of the card that announces a todo sent to several people. Such a
	// card has no Requester, Assignee or Number (added in this fork).
	Assignees []CardAssignee
	// Comment is what a help request says and DeclineReason why a request was declined. Both are
	// only put on the requester's DM (added in this fork).
	Comment       string
	DeclineReason string
}

// PostBotDM posts a DM as the cloud bot user.
func (p *Plugin) PostBotDM(userID string, message string) {
	p.createBotPostDM(&model.Post{
		UserId:  p.BotUserID,
		Message: message,
	}, userID)
}

func appendQuotedLines(lines []string, text string) []string {
	if strings.TrimSpace(text) == "" {
		return lines
	}
	for _, line := range strings.Split(text, "\n") {
		lines = append(lines, "> "+line)
	}
	return lines
}

// PostBotCardDM posts a card-style custom DM post as the Todo bot and returns the created post.
// The plain message, shown where the card cannot be rendered (e.g. the mobile
// app), is written in the receiver's locale and calls the receiver "you".
func (p *Plugin) PostBotCardDM(userID string, card *CardNotification) *model.Post {
	if card == nil {
		return nil
	}

	locale, viewer := p.getUserLocaleAndName(userID)
	return p.createBotPostDM(&model.Post{
		UserId:  p.BotUserID,
		Message: buildCardMessage(locale, viewer, card),
		Type:    "custom_todo",
		Props:   cardProps(card),
	}, userID)
}

// getUserLocaleAndName returns the locale and username of userID with a single lookup.
func (p *Plugin) getUserLocaleAndName(userID string) (string, string) {
	if userID == "" || p.API == nil {
		return p.getDefaultLocale(), ""
	}
	user, appErr := p.API.GetUser(userID)
	if appErr != nil || user == nil {
		return p.getDefaultLocale(), ""
	}
	if user.Locale == localeJA {
		return localeJA, user.Username
	}
	return localeEN, user.Username
}

func cardProps(card *CardNotification) model.StringInterface {
	props := model.StringInterface{
		"type":           "custom_todo",
		"cardType":       card.CardType,
		"message":        card.HeaderMessage,
		"todo":           card.Todo,
		"description":    card.Description,
		"oldTodo":        card.OldTodo,
		"oldDescription": card.OldDescription,
		"postPermalink":  card.PostPermalink,
		"actorName":      card.ActorName,
	}
	if card.IssueID != "" {
		props["issueId"] = card.IssueID
		props["issueID"] = card.IssueID
	}
	if card.Requester != "" {
		props["requester"] = card.Requester
	}
	if card.Assignee != "" {
		props["assignee"] = card.Assignee
	}
	if card.Number > 0 {
		props["number"] = card.Number
	}
	if len(card.Assignees) > 0 {
		props["assignees"] = gobSafe(card.Assignees)
	}
	if card.Comment != "" {
		props["comment"] = card.Comment
	}
	if card.DeclineReason != "" {
		props["declineReason"] = card.DeclineReason
	}
	setMetaProps(props, "", card.Meta)
	setMetaProps(props, "old", card.OldMeta)
	if card.CardType == CardTypeReminder {
		tasks := card.Tasks
		if tasks == nil {
			tasks = []CardTask{}
		}
		// Props are sent over the plugin RPC with gob, which cannot encode []CardTask.
		props["tasks"] = gobSafe(tasks)
	}
	return props
}

// setMetaProps adds the due date, due time and rank of a todo to the post props. prefix is "" for
// the current values and "old" for the values before an edit.
func setMetaProps(props model.StringInterface, prefix string, meta TaskMeta) {
	key := func(name string) string {
		if prefix == "" {
			return name
		}
		return prefix + strings.ToUpper(name[:1]) + name[1:]
	}
	if meta.DueDate != "" {
		props[key("dueDate")] = meta.DueDate
	}
	if meta.DueTime != "" {
		props[key("dueTime")] = meta.DueTime
	}
	if meta.Rank != "" {
		props[key("rank")] = meta.Rank
	}
}

// cardMetaText builds the 4th row of a card: "⏰ Due: ...". It returns an empty string when no due
// date is set. With old values, a changed value is shown as "old → new". The rank is shown in the
// title row instead (see cardRankPrefix).
func cardMetaText(locale string, meta, oldMeta TaskMeta) string {
	dueText := cardMetaChange(locale, formatDue(locale, oldMeta), formatDue(locale, meta))
	if dueText == "" {
		return ""
	}
	return "⏰ " + translate(locale, "card.due", dueText)
}

// cardRankPrefix is the rank put before the title, e.g. "[S] ", or "~~[B]~~ → [A] " for an edit.
func cardRankPrefix(locale string, meta, oldMeta TaskMeta) string {
	label := func(rank string) string {
		if rank == "" {
			return ""
		}
		return "[" + rank + "]"
	}
	text := cardMetaChange(locale, label(oldMeta.Rank), label(meta.Rank))
	if text == "" {
		return ""
	}
	return text + " "
}

// cardMetaChange shows "old → new" when a value was changed. A removed value is shown as "none".
func cardMetaChange(locale, oldValue, newValue string) string {
	if oldValue == newValue {
		return newValue
	}
	if oldValue == "" {
		return newValue
	}
	if newValue == "" {
		newValue = translate(locale, "card.none")
	}
	return fmt.Sprintf("~~%s~~ → %s", oldValue, newValue)
}

// cardPersonLabel names a user in a card: "you" for the viewer, "@name" otherwise.
func cardPersonLabel(locale, viewer, username string) string {
	if viewer != "" && username == viewer {
		return translate(locale, "card.you")
	}
	return translate(locale, "card.person", username)
}

// cardRelation describes who asked whom, e.g. "@alice → you".
func cardRelation(locale, viewer, requester, assignee string) string {
	if requester == "" && assignee == "" {
		return ""
	}
	if assignee == "" || requester == "" || requester == assignee {
		return translate(locale, "card.own_task")
	}
	return translate(locale, "card.relation", cardPersonLabel(locale, viewer, requester), cardPersonLabel(locale, viewer, assignee))
}

// cardChange shows "old → new" when a value was edited, and the value otherwise.
func cardChange(oldValue, newValue string) string {
	if strings.TrimSpace(oldValue) == "" || oldValue == newValue {
		return newValue
	}
	return fmt.Sprintf("~~%s~~ → %s", oldValue, newValue)
}

// appendCardRows adds the rows of a card: title (with the task ID and the rank before it),
// description, relation (or one row per assignee) and, when set, the due date.
func appendCardRows(lines []string, locale, viewer string, number int64, todo, description, requester, assignee string, meta, oldMeta TaskMeta, assignees ...CardAssignee) []string {
	lines = appendQuotedLines(lines, "📌 "+taskIDPrefix(number)+cardRankPrefix(locale, meta, oldMeta)+todo)
	if strings.TrimSpace(description) == "" {
		lines = append(lines, "> 📝 "+translate(locale, "card.no_description"))
	} else {
		lines = appendQuotedLines(lines, "📝 "+description)
	}
	if relation := cardRelation(locale, viewer, requester, assignee); relation != "" {
		lines = append(lines, "> 👤 "+relation)
	}
	for _, to := range assignees {
		lines = append(lines, strings.TrimSpace("> 👤 "+cardPersonLabel(locale, viewer, to.Username)+" "+formatTaskID(to.Number)))
	}
	if metaText := cardMetaText(locale, meta, oldMeta); metaText != "" {
		lines = append(lines, "> "+metaText)
	}
	return lines
}

// appendNoteRows adds the comment of a help request or the reason for declining, below the other rows.
func appendNoteRows(lines []string, locale string, card *CardNotification) []string {
	if card.Comment != "" {
		lines = appendQuotedLines(lines, "💬 "+translate(locale, "card.comment", card.Comment))
	}
	if card.DeclineReason != "" {
		lines = appendQuotedLines(lines, "💬 "+translate(locale, "card.decline_reason", card.DeclineReason))
	}
	return lines
}

// buildCardMessage builds the plain text version of a card with the same rows as the webapp card.
func buildCardMessage(locale, viewer string, card *CardNotification) string {
	lines := []string{fmt.Sprintf("> **%s**", card.HeaderMessage)}

	switch card.CardType {
	case CardTypeReminder:
		for i, task := range card.Tasks {
			if i > 0 {
				lines = append(lines, ">")
			}
			lines = appendCardRows(lines, locale, viewer, task.Number, task.Todo, task.Description, task.Requester, task.Assignee, task.TaskMeta, TaskMeta{})
		}
	case CardTypeEdited:
		description := card.Description
		if strings.TrimSpace(description) != "" || strings.TrimSpace(card.OldDescription) != "" {
			description = cardChange(card.OldDescription, card.Description)
		}
		lines = appendCardRows(lines, locale, viewer, card.Number, cardChange(card.OldTodo, card.Todo), description, card.Requester, card.Assignee, card.Meta, card.OldMeta)
	default:
		lines = appendCardRows(lines, locale, viewer, card.Number, card.Todo, card.Description, card.Requester, card.Assignee, card.Meta, TaskMeta{}, card.Assignees...)
		lines = appendNoteRows(lines, locale, card)
	}

	if card.PostPermalink != "" {
		lines = append(lines, fmt.Sprintf("> [%s](%s)", translate(locale, "common.permalink"), card.PostPermalink))
	}
	return strings.Join(lines, "\n")
}

// PostBotCustomDM posts a DM as the cloud bot user using custom post with action buttons.
func (p *Plugin) PostBotCustomDM(userID, message, todo, description, postPermalink, issueID, requester, assignee string, meta TaskMeta, number int64) *model.Post {
	return p.PostBotCardDM(userID, &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: message,
		Todo:          todo,
		Description:   description,
		PostPermalink: postPermalink,
		IssueID:       issueID,
		Requester:     requester,
		Assignee:      assignee,
		Meta:          meta,
		Number:        number,
	})
}

func (p *Plugin) createBotPostDM(post *model.Post, userID string) *model.Post {
	channel, appError := p.API.GetDirectChannel(userID, p.BotUserID)

	if appError != nil {
		p.API.LogError("Unable to get direct channel for bot err=" + appError.Error())
		return nil
	}
	if channel == nil {
		p.API.LogError("Could not get direct channel for bot and user_id=%s", userID)
		return nil
	}

	post.ChannelId = channel.Id
	createdPost, appError := p.API.CreatePost(post)

	if appError != nil {
		p.API.LogError("Unable to create bot post DM err=" + appError.Error())
		return nil
	}

	return createdPost
}

// ReplyPostBot posts a card in the same thread as the post postID. The card
// carries no issue ID, so it never shows the accept/decline buttons. The plain
// message is written in the executor's locale and names everyone by username,
// since everyone following the thread can read it.
func (p *Plugin) ReplyPostBot(postID, locale string, card *CardNotification) error {
	if postID == "" {
		return errors.New("post ID not defined")
	}
	if card == nil {
		return errors.New("card not defined")
	}

	post, appErr := p.API.GetPost(postID)
	if appErr != nil {
		return appErr
	}
	rootID := post.Id
	if post.RootId != "" {
		rootID = post.RootId
	}

	threadCard := *card
	threadCard.IssueID = ""
	_, appErr = p.API.CreatePost(&model.Post{
		UserId:    p.BotUserID,
		ChannelId: post.ChannelId,
		Message:   buildCardMessage(locale, "", &threadCard),
		RootId:    rootID,
		Type:      "custom_todo",
		Props:     cardProps(&threadCard),
	})

	if appErr != nil {
		return appErr
	}

	return nil
}
