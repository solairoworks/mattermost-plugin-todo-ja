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
)

// CardNotification represents structured data for a card-style Bot DM post.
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
func (p *Plugin) PostBotCardDM(userID string, card *CardNotification) *model.Post {
	if card == nil {
		return nil
	}

	quotedLines := []string{fmt.Sprintf("> **%s**", card.HeaderMessage)}
	if card.CardType == CardTypeEdited {
		quotedLines = appendQuotedLines(quotedLines, card.OldTodo)
		if strings.TrimSpace(card.OldDescription) != "" {
			quotedLines = appendQuotedLines(quotedLines, card.OldDescription)
		}
		quotedLines = append(quotedLines, "> ↓")
		quotedLines = appendQuotedLines(quotedLines, card.Todo)
		if strings.TrimSpace(card.Description) != "" {
			quotedLines = appendQuotedLines(quotedLines, card.Description)
		}
	} else {
		quotedLines = appendQuotedLines(quotedLines, card.Todo)
		if strings.TrimSpace(card.Description) != "" {
			quotedLines = append(quotedLines, ">")
			quotedLines = appendQuotedLines(quotedLines, card.Description)
		}
	}
	formattedMessage := strings.Join(quotedLines, "\n")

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

	return p.createBotPostDM(&model.Post{
		UserId:  p.BotUserID,
		Message: formattedMessage,
		Type:    "custom_todo",
		Props:   props,
	}, userID)
}

// PostBotCustomDM posts a DM as the cloud bot user using custom post with action buttons.
func (p *Plugin) PostBotCustomDM(userID, message, todo, description, postPermalink, issueID string) *model.Post {
	return p.PostBotCardDM(userID, &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: message,
		Todo:          todo,
		Description:   description,
		PostPermalink: postPermalink,
		IssueID:       issueID,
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

// ReplyPostBot post a message and a todo in the same thread as the post postID
func (p *Plugin) ReplyPostBot(postID, message, todo, postPermalink, locale string) error {
	if postID == "" {
		return errors.New("post ID not defined")
	}

	post, appErr := p.API.GetPost(postID)
	if appErr != nil {
		return appErr
	}
	rootID := post.Id
	if post.RootId != "" {
		rootID = post.RootId
	}

	permalinkLabel := translate(locale, "common.permalink")
	postPermalink = fmt.Sprintf("[%s](%s)", permalinkLabel, postPermalink)
	quotedTodo := "\n> " + strings.Join([]string{todo, postPermalink}, "\n> ")
	_, appErr = p.API.CreatePost(&model.Post{
		UserId:    p.BotUserID,
		ChannelId: post.ChannelId,
		Message:   message + quotedTodo,
		RootId:    rootID,
	})

	if appErr != nil {
		return appErr
	}

	return nil
}
