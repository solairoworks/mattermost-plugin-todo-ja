package main

import (
	"fmt"
	"strings"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/pkg/errors"
)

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

// PostBotCustomDM posts a DM as the cloud bot user using custom post with action buttons.
func (p *Plugin) PostBotCustomDM(userID, message, todo, description, postPermalink, issueID string) {
	quotedLines := []string{fmt.Sprintf("> **%s**", message)}
	quotedLines = appendQuotedLines(quotedLines, todo)
	if strings.TrimSpace(description) != "" {
		quotedLines = append(quotedLines, ">")
		quotedLines = appendQuotedLines(quotedLines, description)
	}
	formattedMessage := strings.Join(quotedLines, "\n")

	p.createBotPostDM(&model.Post{
		UserId:  p.BotUserID,
		Message: formattedMessage,
		Type:    "custom_todo",
		Props: map[string]interface{}{
			"type":          "custom_todo",
			"message":       message,
			"todo":          todo,
			"description":   description,
			"postPermalink": postPermalink,
			"issueId":       issueID,
		},
	}, userID)
}

func (p *Plugin) createBotPostDM(post *model.Post, userID string) {
	channel, appError := p.API.GetDirectChannel(userID, p.BotUserID)

	if appError != nil {
		p.API.LogError("Unable to get direct channel for bot err=" + appError.Error())
		return
	}
	if channel == nil {
		p.API.LogError("Could not get direct channel for bot and user_id=%s", userID)
		return
	}

	post.ChannelId = channel.Id
	_, appError = p.API.CreatePost(post)

	if appError != nil {
		p.API.LogError("Unable to create bot post DM err=" + appError.Error())
	}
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
