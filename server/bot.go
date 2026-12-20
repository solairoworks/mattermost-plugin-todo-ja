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
	if card.CardType == CardTypeReminder {
		tasks := card.Tasks
		if tasks == nil {
			tasks = []CardTask{}
		}
		props["tasks"] = tasks
	}
	return props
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

// appendCardRows adds the three rows of a card: title, description and relation.
func appendCardRows(lines []string, locale, viewer, todo, description, requester, assignee string) []string {
	lines = appendQuotedLines(lines, "📌 "+todo)
	if strings.TrimSpace(description) == "" {
		lines = append(lines, "> 📝 "+translate(locale, "card.no_description"))
	} else {
		lines = appendQuotedLines(lines, "📝 "+description)
	}
	if relation := cardRelation(locale, viewer, requester, assignee); relation != "" {
		lines = append(lines, "> 👤 "+relation)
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
			lines = appendCardRows(lines, locale, viewer, task.Todo, task.Description, task.Requester, task.Assignee)
		}
	case CardTypeEdited:
		description := card.Description
		if strings.TrimSpace(description) != "" || strings.TrimSpace(card.OldDescription) != "" {
			description = cardChange(card.OldDescription, card.Description)
		}
		lines = appendCardRows(lines, locale, viewer, cardChange(card.OldTodo, card.Todo), description, card.Requester, card.Assignee)
	default:
		lines = appendCardRows(lines, locale, viewer, card.Todo, card.Description, card.Requester, card.Assignee)
	}

	if card.PostPermalink != "" {
		lines = append(lines, fmt.Sprintf("> [%s](%s)", translate(locale, "common.permalink"), card.PostPermalink))
	}
	return strings.Join(lines, "\n")
}

// PostBotCustomDM posts a DM as the cloud bot user using custom post with action buttons.
func (p *Plugin) PostBotCustomDM(userID, message, todo, description, postPermalink, issueID, requester, assignee string) *model.Post {
	return p.PostBotCardDM(userID, &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: message,
		Todo:          todo,
		Description:   description,
		PostPermalink: postPermalink,
		IssueID:       issueID,
		Requester:     requester,
		Assignee:      assignee,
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
