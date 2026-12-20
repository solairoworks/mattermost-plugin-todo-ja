// Added in this fork: tests for the unified notification cards.

package main

import (
	"bytes"
	"encoding/gob"
	"testing"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/public/plugin/plugintest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

func TestCardRelation(t *testing.T) {
	assert.Equal(t, "@alice さん → あなた", cardRelation(localeJA, "bob", "alice", "bob"))
	assert.Equal(t, "あなた → @alice さん", cardRelation(localeJA, "bob", "bob", "alice"))
	assert.Equal(t, "@alice → @bob", cardRelation(localeEN, "", "alice", "bob"))
	assert.Equal(t, "You → @alice", cardRelation(localeEN, "bob", "bob", "alice"))
	assert.Equal(t, "自分のタスク", cardRelation(localeJA, "bob", "bob", ""))
	assert.Equal(t, "自分のタスク", cardRelation(localeJA, "bob", "bob", "bob"))
	assert.Equal(t, "", cardRelation(localeJA, "bob", "", ""))
}

func TestBuildCardMessageHasThreeRows(t *testing.T) {
	msg := buildCardMessage(localeJA, "bob", &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: "@alice さん から新しいタスクが届きました",
		Todo:          "見積書",
		Requester:     "alice",
		Assignee:      "bob",
		PostPermalink: "http://example.com/pl/1",
	})
	assert.Equal(t, "> **@alice さん から新しいタスクが届きました**\n"+
		"> 📌 見積書\n"+
		"> 📝 説明なし\n"+
		"> 👤 @alice さん → あなた\n"+
		"> [投稿へのリンク](http://example.com/pl/1)", msg)
}

func TestBuildCardMessageEdited(t *testing.T) {
	msg := buildCardMessage(localeEN, "alice", &CardNotification{
		CardType:       CardTypeEdited,
		HeaderMessage:  "@bob edited a Todo",
		Todo:           "new",
		OldTodo:        "old",
		Description:    "same",
		OldDescription: "same",
		Requester:      "alice",
		Assignee:       "bob",
	})
	assert.Equal(t, "> **@bob edited a Todo**\n> 📌 ~~old~~ → new\n> 📝 same\n> 👤 You → @bob", msg)
}

func TestBuildCardMessageReminder(t *testing.T) {
	msg := buildCardMessage(localeJA, "bob", &CardNotification{
		CardType:      CardTypeReminder,
		HeaderMessage: "header",
		Tasks: []CardTask{
			{Todo: "a", Description: "line1\nline2", Requester: "alice", Assignee: "bob"},
			{Todo: "b", Requester: "bob"},
		},
	})
	assert.Equal(t, "> **header**\n"+
		"> 📌 a\n> 📝 line1\n> line2\n> 👤 @alice さん → あなた\n"+
		">\n"+
		"> 📌 b\n> 📝 説明なし\n> 👤 自分のタスク", msg)
}

func TestReminderTasks(t *testing.T) {
	tasks := reminderTasks("bob", []*ExtendedIssue{
		{Issue: Issue{Message: "own"}},
		nil,
		{Issue: Issue{Message: "accepted", Description: "d"}, ForeignUser: "alice"},
	})
	require.Len(t, tasks, 2)
	assert.Equal(t, CardTask{Todo: "own", Requester: "bob"}, tasks[0])
	assert.Equal(t, CardTask{Todo: "accepted", Description: "d", Requester: "alice", Assignee: "bob"}, tasks[1])
}

func TestCardPropsKeepsExistingKeys(t *testing.T) {
	props := cardProps(&CardNotification{CardType: CardTypeRequest, IssueID: "i1", Requester: "alice", Assignee: "bob"})
	assert.Equal(t, "custom_todo", props["type"])
	assert.Equal(t, "i1", props["issueId"])
	assert.Equal(t, "i1", props["issueID"])
	assert.Equal(t, "alice", props["requester"])
	assert.Equal(t, "bob", props["assignee"])
	assert.NotContains(t, props, "tasks")

	reminder := cardProps(&CardNotification{CardType: CardTypeReminder})
	assert.Equal(t, []interface{}{}, reminder["tasks"])
	assert.NotContains(t, reminder, "requester")
}

func newCardTestPlugin(api *plugintest.API) *Plugin {
	p := &Plugin{BotUserID: "bot"}
	p.SetAPI(api)
	return p
}

func TestPostBotCardDMUsesReceiverLocaleAndName(t *testing.T) {
	api := &plugintest.API{}
	api.On("GetUser", "bob").Return(&model.User{Id: "bob", Username: "bob", Locale: localeJA}, nil)
	api.On("GetDirectChannel", "bob", "bot").Return(&model.Channel{Id: "dm"}, nil)
	var created *model.Post
	api.On("CreatePost", mock.Anything).Run(func(args mock.Arguments) {
		created = args.Get(0).(*model.Post)
	}).Return(&model.Post{Id: "p1"}, nil)

	p := newCardTestPlugin(api)
	post := p.PostBotCardDM("bob", &CardNotification{
		CardType: CardTypeCompleted, HeaderMessage: "h", Todo: "t", Requester: "bob", Assignee: "alice",
	})

	require.NotNil(t, post)
	require.NotNil(t, created)
	assert.Equal(t, "custom_todo", created.Type)
	assert.Equal(t, "dm", created.ChannelId)
	assert.Contains(t, created.Message, "> 👤 あなた → @alice さん")
	assert.Equal(t, "alice", created.Props["assignee"])
}

func TestReplyPostBotPostsCardWithoutButtons(t *testing.T) {
	api := &plugintest.API{}
	api.On("GetPost", "post1").Return(&model.Post{Id: "post1", ChannelId: "ch", RootId: "root"}, nil)
	var created *model.Post
	api.On("CreatePost", mock.Anything).Run(func(args mock.Arguments) {
		created = args.Get(0).(*model.Post)
	}).Return(&model.Post{Id: "p2"}, nil)

	p := newCardTestPlugin(api)
	card := &CardNotification{
		CardType: CardTypeRequest, HeaderMessage: "h", Todo: "t", IssueID: "i1", Requester: "alice", Assignee: "bob",
	}
	require.NoError(t, p.ReplyPostBot("post1", localeEN, card))

	require.NotNil(t, created)
	assert.Equal(t, "root", created.RootId)
	assert.Equal(t, "ch", created.ChannelId)
	assert.Equal(t, "custom_todo", created.Type)
	assert.NotContains(t, created.Props, "issueID")
	assert.NotContains(t, created.Props, "issueId")
	assert.Contains(t, created.Message, "> 👤 @alice → @bob")
	assert.Equal(t, "i1", card.IssueID, "the caller's card must not be modified")
}

func TestBuildCardMessageWithDueAndRank(t *testing.T) {
	msg := buildCardMessage(localeJA, "bob", &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: "header",
		Todo:          "見積書",
		Requester:     "alice",
		Assignee:      "bob",
		Meta:          TaskMeta{DueDate: "2026-12-25", DueTime: "18:00", Rank: "S"},
	})
	assert.Equal(t, "> **header**\n> 📌 [S] 見積書\n> 📝 説明なし\n> 👤 @alice さん → あなた\n> ⏰ 期限: 2026年12月25日(金) 18:00", msg)

	// No time: only the date is shown. No rank: the rank is left out.
	msg = buildCardMessage(localeEN, "", &CardNotification{
		CardType:      CardTypeRequest,
		HeaderMessage: "header",
		Todo:          "task",
		Meta:          TaskMeta{DueDate: "2026-12-25"},
	})
	assert.Equal(t, "> **header**\n> 📌 task\n> 📝 No description\n> ⏰ Due: Fri, December 25, 2026", msg)
}

func TestBuildCardMessageEditedMeta(t *testing.T) {
	msg := buildCardMessage(localeEN, "alice", &CardNotification{
		CardType:      CardTypeEdited,
		HeaderMessage: "edited",
		Todo:          "t",
		Meta:          TaskMeta{DueDate: "2026-12-26", Rank: "A"},
		OldMeta:       TaskMeta{DueDate: "2026-12-25", DueTime: "09:00", Rank: "B"},
	})
	assert.Contains(t, msg, "> 📌 ~~[B]~~ → [A] t\n")
	assert.Contains(t, msg, "> ⏰ Due: ~~Fri, December 25, 2026 09:00~~ → Sat, December 26, 2026")
	assert.NotContains(t, msg, "Rank")

	// Removing the rank shows "None".
	msg = buildCardMessage(localeEN, "alice", &CardNotification{
		CardType:      CardTypeEdited,
		HeaderMessage: "edited",
		Todo:          "t",
		Meta:          TaskMeta{DueDate: "2026-12-26"},
		OldMeta:       TaskMeta{DueDate: "2026-12-26", Rank: "B"},
	})
	assert.Contains(t, msg, "> 📌 ~~[B]~~ → None t\n")
}

func TestCardPropsMeta(t *testing.T) {
	props := cardProps(&CardNotification{
		CardType: CardTypeEdited,
		Meta:     TaskMeta{DueDate: "2026-12-26", Rank: "A"},
		OldMeta:  TaskMeta{DueDate: "2026-12-25", DueTime: "09:00"},
	})
	assert.Equal(t, "2026-12-26", props["dueDate"])
	assert.Equal(t, "A", props["rank"])
	assert.NotContains(t, props, "dueTime")
	assert.Equal(t, "2026-12-25", props["oldDueDate"])
	assert.Equal(t, "09:00", props["oldDueTime"])
	assert.NotContains(t, props, "oldRank")
}

// Post props travel over the plugin RPC with gob: every value must be encodable, or the RPC
// connection breaks and every later API call of the plugin fails.
func TestCardPropsAreGobEncodable(t *testing.T) {
	props := cardProps(&CardNotification{
		CardType: CardTypeReminder,
		Tasks:    []CardTask{{Todo: "a", TaskMeta: TaskMeta{DueDate: "2026-12-25", Rank: "S"}}},
		Meta:     TaskMeta{DueDate: "2026-12-25", Rank: "S"},
	})
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&model.Post{Props: props}))

	tasks, ok := props["tasks"].([]interface{})
	require.True(t, ok)
	require.Len(t, tasks, 1)
	task := tasks[0].(map[string]interface{})
	assert.Equal(t, "a", task["todo"])
	assert.Equal(t, "2026-12-25", task["due_date"])
	assert.Equal(t, "S", task["rank"])
}
