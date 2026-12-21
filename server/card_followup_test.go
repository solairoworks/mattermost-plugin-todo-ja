// Added in this fork: tests for the follow-up buttons of a declined card.

package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
)

func followUpPlugin(t *testing.T, cardType string) (*Plugin, *plugintest.API, *model.Post) {
	t.Helper()
	api := &plugintest.API{}
	t.Cleanup(func() { api.AssertExpectations(t) })
	post := &model.Post{
		Id:        "card1",
		UserId:    "bot",
		ChannelId: "dm1",
		Type:      "custom_todo",
		Props:     model.StringInterface{"cardType": cardType},
	}
	api.On("GetPost", "card1").Return(post, nil).Maybe()
	api.On("GetDirectChannel", "me", "bot").Return(&model.Channel{Id: "dm1"}, nil).Maybe()
	p := &Plugin{BotUserID: "bot"}
	p.SetAPI(api)
	return p, api, post
}

func postFollowUp(p *Plugin, userID, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/card_followup", strings.NewReader(body))
	req.Header.Set("Mattermost-User-ID", userID)
	w := httptest.NewRecorder()
	p.handleCardFollowUp(w, req)
	return w
}

func TestCardFollowUpRecordsFirstAnswerOnly(t *testing.T) {
	p, api, post := followUpPlugin(t, CardTypeDeclined)
	api.On("UpdatePost", mock.Anything).Return(post, nil).Once()

	w := postFollowUp(p, "me", `{"post_id":"card1","action":"reassign"}`)
	assert.Equal(t, http.StatusOK, w.Code)
	assert.Equal(t, followUpReassign, post.Props[propFollowUp])

	// A second answer changes nothing and does not update the post again.
	w = postFollowUp(p, "me", `{"post_id":"card1","action":"ack"}`)
	assert.Equal(t, http.StatusOK, w.Code)
	assert.Equal(t, followUpReassign, post.Props[propFollowUp])
}

func TestCardFollowUpRejectsBadRequests(t *testing.T) {
	t.Run("bad action", func(t *testing.T) {
		p, _, _ := followUpPlugin(t, CardTypeDeclined)
		w := postFollowUp(p, "me", `{"post_id":"card1","action":"x"}`)
		assert.Equal(t, http.StatusBadRequest, w.Code)
	})
	t.Run("someone else's card", func(t *testing.T) {
		p, api, _ := followUpPlugin(t, CardTypeDeclined)
		api.On("GetDirectChannel", "other", "bot").Return(&model.Channel{Id: "dm2"}, nil)
		w := postFollowUp(p, "other", `{"post_id":"card1","action":"ack"}`)
		assert.Equal(t, http.StatusForbidden, w.Code)
	})
	t.Run("not a declined card", func(t *testing.T) {
		p, _, post := followUpPlugin(t, CardTypeRequest)
		w := postFollowUp(p, "me", `{"post_id":"card1","action":"ack"}`)
		assert.Equal(t, http.StatusBadRequest, w.Code)
		assert.Empty(t, post.Props[propFollowUp])
	})
}
