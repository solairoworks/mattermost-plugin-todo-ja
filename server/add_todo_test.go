// Added in this fork: tests for adding a todo for several people at once.

package main

import (
	"bytes"
	"encoding/gob"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

// newAddPlugin returns a plugin whose user IDs are the usernames without "name_". The user "nobody"
// does not exist. Created posts are collected; the post "post1" is a channel message.
func newAddPlugin(t *testing.T) (*Plugin, *plugintest.API, *[]*model.Post) {
	t.Helper()
	api, _ := newMemoryKVAPI(t)
	api.On("PublishWebSocketEvent", mock.Anything, mock.Anything, mock.Anything).Return()
	api.On("LogDebug", mock.Anything).Return()
	api.On("LogError", "Unable to find user", "username", "name_nobody", "err", mock.Anything).Return()
	api.On("GetUserByUsername", "name_nobody").Return(nil, model.NewAppError("GetUserByUsername", "not_found", nil, "", http.StatusNotFound))
	api.On("GetUserByUsername", mock.AnythingOfType("string")).Return(
		func(username string) (*model.User, *model.AppError) {
			return &model.User{Id: strings.TrimPrefix(username, "name_"), Username: username}, nil
		})
	api.On("GetDirectChannel", mock.AnythingOfType("string"), "bot").Return(
		func(userID, _ string) (*model.Channel, *model.AppError) {
			return &model.Channel{Id: "dm_" + userID}, nil
		})
	api.On("GetPost", "post1").Return(&model.Post{Id: "post1", ChannelId: "town"}, nil)
	created := &[]*model.Post{}
	api.On("CreatePost", mock.Anything).Return(
		func(post *model.Post) (*model.Post, *model.AppError) {
			saved := post.Clone()
			saved.Id = "p" + strconv.Itoa(len(*created))
			*created = append(*created, saved)
			return saved, nil
		})

	p := &Plugin{BotUserID: "bot"}
	p.SetAPI(api)
	p.tracker = noopTracker{}
	p.listManager = NewListManager(api, nil)
	return p, api, created
}

func postAdd(t *testing.T, p *Plugin, body string) (int, []AddResult) {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/add", strings.NewReader(body))
	req.Header.Set("Mattermost-User-ID", "me")
	w := httptest.NewRecorder()
	p.handleAdd(w, req)
	response := AddResponse{}
	if w.Code == http.StatusOK {
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &response), w.Body.String())
	}
	return w.Code, response.Results
}

func postsIn(posts []*model.Post, channelID string) []*model.Post {
	var found []*model.Post
	for _, post := range posts {
		if post.ChannelId == channelID {
			found = append(found, post)
		}
	}
	return found
}

func TestAddForSeveralPeople(t *testing.T) {
	p, _, created := newAddPlugin(t)
	require.NoError(t, p.saveAllowIncomingTaskRequestsPreference("closed", false))

	code, results := postAdd(t, p, `{"message":"training","post_id":"post1","rank":"A",`+
		`"send_to_list":["name_ann","name_me","name_closed","name_nobody","name_bob","name_ann"]}`)

	require.Equal(t, http.StatusOK, code)
	assert.Equal(t, []AddResult{
		{Username: "name_ann", Status: AddStatusAdded},
		{Username: "name_me", Status: AddStatusAdded},
		{Username: "name_closed", Status: AddStatusBlocked},
		{Username: "name_nobody", Status: AddStatusFailed},
		{Username: "name_bob", Status: AddStatusAdded},
	}, results)

	// One todo per assignee, each with its own number. The sender keeps their own.
	ann := issueNumber(t, p.listManager, "ann", InListKey, 0)
	bob := issueNumber(t, p.listManager, "bob", InListKey, 0)
	own := issueNumber(t, p.listManager, "me", MyListKey, 0)
	assert.Len(t, listIDs(t, p.listManager, "me", OutListKey), 2)
	assert.Len(t, listIDs(t, p.listManager, "me", MyListKey), 1)
	assert.Empty(t, listIDs(t, p.listManager, "closed", InListKey))
	assert.ElementsMatch(t, []int64{1, 2, 3}, []int64{ann, own, bob})

	// A request card per receiver, and the sender is told who does not accept requests.
	require.Len(t, postsIn(*created, "dm_ann"), 1)
	require.Len(t, postsIn(*created, "dm_bob"), 1)
	require.Len(t, postsIn(*created, "dm_me"), 1)
	assert.Equal(t, CardTypeBlocked, postsIn(*created, "dm_me")[0].Props["cardType"])

	// A single reply in the thread lists the receivers with their task IDs.
	replies := postsIn(*created, "town")
	require.Len(t, replies, 1)
	assert.Equal(t, "post1", replies[0].RootId)
	assert.NotContains(t, replies[0].Props, "issueID")
	assert.NotContains(t, replies[0].Props, "number")
	assert.Len(t, replies[0].Props["assignees"], 2)
	assert.Contains(t, replies[0].Message, "to 2 people")
	assert.Contains(t, replies[0].Message, "@name_ann "+formatTaskID(ann))
	assert.Contains(t, replies[0].Message, "@name_bob "+formatTaskID(bob))
}

func TestAddForListWithOneReceiverRepliesLikeASingleSend(t *testing.T) {
	p, _, created := newAddPlugin(t)

	code, _ := postAdd(t, p, `{"message":"task","post_id":"post1","send_to_list":["name_me","name_ann"]}`)

	require.Equal(t, http.StatusOK, code)
	replies := postsIn(*created, "town")
	require.Len(t, replies, 1)
	assert.Equal(t, "name_ann", replies[0].Props["assignee"])
	assert.NotContains(t, replies[0].Props, "assignees")
}

func TestAddForSomeoneWhoBlocksRequests(t *testing.T) {
	p, _, _ := newAddPlugin(t)
	require.NoError(t, p.saveAllowIncomingTaskRequestsPreference("closed", false))

	code, results := postAdd(t, p, `{"message":"task","send_to":"name_closed"}`)

	require.Equal(t, http.StatusOK, code)
	assert.Equal(t, []AddResult{{Username: "name_closed", Status: AddStatusBlocked}}, results)
	assert.Empty(t, listIDs(t, p.listManager, "me", OutListKey))
}

func TestAddForTooManyPeople(t *testing.T) {
	p, _, _ := newAddPlugin(t)
	usernames := []string{}
	for i := 0; i <= MaxBulkAssignees; i++ {
		usernames = append(usernames, "name_u"+strconv.Itoa(i))
	}
	list, err := json.Marshal(usernames)
	require.NoError(t, err)

	code, _ := postAdd(t, p, `{"message":"task","send_to_list":`+string(list)+`}`)
	assert.Equal(t, http.StatusBadRequest, code)

	code, _ = postAdd(t, p, `{"message":"task","send_to_list":["name_ann",""]}`)
	assert.Equal(t, http.StatusBadRequest, code)
	assert.Empty(t, listIDs(t, p.listManager, "me", OutListKey))
}

func TestCardForSeveralAssignees(t *testing.T) {
	card := &CardNotification{
		CardType:  CardTypeRequest,
		Todo:      "task",
		Meta:      TaskMeta{DueDate: "2026-12-31"},
		Assignees: []CardAssignee{{Username: "ann", Number: 128}, {Username: "bob"}},
	}

	msg := buildCardMessage(localeJA, "", card)
	assert.Contains(t, msg, "📌 task\n")
	assert.Contains(t, msg, "> 👤 @ann さん T-128\n> 👤 @bob さん\n> ⏰")

	props := cardProps(card)
	// Post props travel over the plugin RPC with gob.
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&model.Post{Props: props}))
	assert.Len(t, props["assignees"], 2)
}
