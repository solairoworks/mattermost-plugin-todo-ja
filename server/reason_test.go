// Added in this fork: tests for the comment of a help request and the reason for declining.

package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// sendPending sends a todo from "boss" to "me" that is not accepted and returns the ID of my copy.
func sendPending(t *testing.T, p *Plugin, postID string) string {
	t.Helper()
	id, _, err := p.listManager.SendIssue("boss", "me", "task", "", "desc", postID, TaskMeta{})
	require.NoError(t, err)
	return id
}

func postAs(handler http.HandlerFunc, userID, body string) int {
	req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
	req.Header.Set("Mattermost-User-ID", userID)
	w := httptest.NewRecorder()
	handler(w, req)
	return w.Code
}

func newReasonPlugin(t *testing.T, config *configuration) (*Plugin, *[]*model.Post) {
	t.Helper()
	p, _, created := newAddPlugin(t)
	p.configuration = config
	return p, created
}

func TestCheckReason(t *testing.T) {
	text, err := checkReason("  one\r\ntwo \n", true)
	require.NoError(t, err)
	assert.Equal(t, "one\ntwo", text)

	text, err = checkReason(" \n ", false)
	require.NoError(t, err)
	assert.Empty(t, text)

	_, err = checkReason(" \n ", true)
	assert.ErrorIs(t, err, errReasonRequired)

	// The limit counts characters, not bytes.
	_, err = checkReason(strings.Repeat("あ", MaxReasonLength), false)
	assert.NoError(t, err)
	_, err = checkReason(strings.Repeat("あ", MaxReasonLength+1), false)
	assert.Error(t, err)
}

func TestDeclineWithReason(t *testing.T) {
	p, created := newReasonPlugin(t, &configuration{RequireDeclineReason: true})
	id := sendPending(t, p, "post1")

	assert.Equal(t, http.StatusBadRequest, postAs(p.handleDecline, "me", `{"id":"`+id+`","reason":"  "}`))
	assert.Len(t, listIDs(t, p.listManager, "me", InListKey), 1)

	require.Equal(t, http.StatusOK, postAs(p.handleDecline, "me", `{"id":"`+id+`","reason":" busy\nthis week "}`))

	dm := postsIn(*created, "dm_boss")
	require.Len(t, dm, 1)
	assert.Equal(t, "busy\nthis week", dm[0].Props["declineReason"])
	assert.Contains(t, dm[0].Message, "> 💬 Reason for declining: busy\n> this week")

	// The reply in the thread is seen by others, so it does not carry the reason.
	replies := postsIn(*created, "town")
	require.Len(t, replies, 1)
	assert.NotContains(t, replies[0].Props, "declineReason")
	assert.NotContains(t, replies[0].Message, "busy")

	// Both parties keep the reason in their history.
	for _, userID := range []string{"me", "boss"} {
		entries := getHistory(t, p.listManager, userID)
		require.Len(t, entries, 1)
		assert.Equal(t, HistoryStatusDeclined, entries[0].Status)
		assert.Equal(t, "busy\nthis week", entries[0].DeclineReason)
	}
}

func TestDeclineWithoutReasonWhenOptional(t *testing.T) {
	p, created := newReasonPlugin(t, &configuration{})
	id := sendPending(t, p, "")

	require.Equal(t, http.StatusOK, postAs(p.handleDecline, "me", `{"id":"`+id+`"}`))

	dm := postsIn(*created, "dm_boss")
	require.Len(t, dm, 1)
	assert.NotContains(t, dm[0].Props, "declineReason")
	assert.NotContains(t, dm[0].Message, "💬")
	assert.Empty(t, getHistory(t, p.listManager, "boss")[0].DeclineReason)
}

func TestRemoveCannotSkipTheRequiredReason(t *testing.T) {
	p, _ := newReasonPlugin(t, &configuration{RequireDeclineReason: true})
	pending := sendPending(t, p, "")
	assert.Equal(t, http.StatusBadRequest, postAs(p.handleRemove, "me", `{"id":"`+pending+`"}`))
	assert.Len(t, listIDs(t, p.listManager, "me", InListKey), 1)

	// The sender taking a request back, and deleting an accepted or own todo, declines nothing.
	sent := listIDs(t, p.listManager, "boss", OutListKey)[0]
	assert.Equal(t, http.StatusOK, postAs(p.handleRemove, "boss", `{"id":"`+sent+`"}`))

	accepted := sendPending(t, p, "")
	_, _, _, err := p.listManager.AcceptIssue("me", accepted)
	require.NoError(t, err)
	assert.Equal(t, http.StatusOK, postAs(p.handleRemove, "me", `{"id":"`+accepted+`"}`))

	own, err := p.listManager.AddIssue("me", "own", "", "", "", TaskMeta{})
	require.NoError(t, err)
	assert.Equal(t, http.StatusOK, postAs(p.handleRemove, "me", `{"id":"`+own.ID+`"}`))
}

func TestHelpComment(t *testing.T) {
	p, created := newReasonPlugin(t, &configuration{RequireHelpComment: true})
	id := sendPending(t, p, "post1")

	assert.Equal(t, http.StatusBadRequest, postAs(p.handleHelp, "me", `{"id":"`+id+`"}`))
	assert.Empty(t, *created)

	require.Equal(t, http.StatusOK, postAs(p.handleHelp, "me", `{"id":"`+id+`","comment":"how to start? 100%"}`))

	require.Len(t, *created, 1)
	post := (*created)[0]
	assert.Equal(t, "dm_boss", post.ChannelId)
	assert.Equal(t, "how to start? 100%", post.Props["comment"])
	assert.Contains(t, post.Message, "> 💬 Comment: how to start? 100%")
}

func TestCardMessageNoteRowsInJapanese(t *testing.T) {
	message := buildCardMessage(localeJA, "boss", &CardNotification{CardType: CardTypeHelp, Todo: "task", Comment: "相談", PostPermalink: "link"})
	assert.Contains(t, message, "> 💬 コメント: 相談\n> [")

	message = buildCardMessage(localeJA, "boss", &CardNotification{CardType: CardTypeDeclined, Todo: "task", DeclineReason: "多忙"})
	assert.Contains(t, message, "> 💬 お断り理由: 多忙")
}

func TestClientConfigIncludesReasonSettings(t *testing.T) {
	config := &configuration{RequireHelpComment: true}
	client := config.clientConfig()
	assert.Equal(t, true, client["require_help_comment"])
	assert.Equal(t, false, client["require_decline_reason"])
	assert.Equal(t, true, client["history_enabled"])

	config.HistoryRetentionDays = retentionDays{Value: 0, Set: true}
	assert.Equal(t, false, config.clientConfig()["history_enabled"])

	p := &Plugin{}
	assert.True(t, p.hasClientConfigChanged(&configuration{}, &configuration{RequireDeclineReason: true}))
	assert.True(t, p.hasClientConfigChanged(&configuration{}, config))
}
