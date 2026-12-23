// Added in this fork: tests for the due date / time and rank of a todo.

package main

import (
	"bytes"
	"encoding/gob"
	"encoding/json"
	"strings"
	"testing"

	_ "github.com/mattermost/mattermost/server/public/plugin" // registers the gob types of the plugin RPC
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTaskMetaValidate(t *testing.T) {
	valid := []TaskMeta{
		{},
		{Rank: "SSS"},
		{DueDate: "2026-12-25"},
		{DueDate: "2026-12-25", DueTime: "18:00", Rank: "Z"},
		{DueDate: "2020-01-01"}, // past dates are allowed
	}
	for _, m := range valid {
		assert.NoError(t, m.Validate(), "%+v", m)
	}

	invalid := []TaskMeta{
		{DueDate: "2026/12/25"},
		{DueDate: "2026-13-01"},
		{DueDate: "2026-12-25", DueTime: "25:00"},
		{DueTime: "18:00"},
		{Rank: "H"},
		{Rank: "s"},
	}
	for _, m := range invalid {
		assert.Error(t, m.Validate(), "%+v", m)
	}
}

func TestValidMetaNormalizes(t *testing.T) {
	m, err := validMeta(TaskMeta{DueDate: " 2026-12-25 ", DueTime: " 18:00", Rank: " A "})
	require.NoError(t, err)
	assert.Equal(t, TaskMeta{DueDate: "2026-12-25", DueTime: "18:00", Rank: "A"}, m)

	// A time without a date is dropped silently by normalization only when the date is empty
	m, err = validMeta(TaskMeta{DueTime: "18:00"})
	require.NoError(t, err)
	assert.Equal(t, TaskMeta{}, m)
}

func TestFormatDue(t *testing.T) {
	assert.Equal(t, "", formatDue(localeJA, TaskMeta{}))
	assert.Equal(t, "2026年12月25日(金)", formatDue(localeJA, TaskMeta{DueDate: "2026-12-25"}))
	assert.Equal(t, "2026年12月25日(金) 09:30", formatDue(localeJA, TaskMeta{DueDate: "2026-12-25", DueTime: "09:30"}))
	assert.Equal(t, "Fri, December 25, 2026 09:30", formatDue(localeEN, TaskMeta{DueDate: "2026-12-25", DueTime: "09:30"}))
}

func TestIssueJSONKeepsOldDataCompatible(t *testing.T) {
	var issue Issue
	require.NoError(t, json.Unmarshal([]byte(`{"id":"a","message":"m","create_at":1}`), &issue))
	assert.True(t, issue.TaskMeta.IsEmpty())

	data, err := json.Marshal(&Issue{ID: "a", Message: "m"})
	require.NoError(t, err)
	assert.False(t, strings.Contains(string(data), "due_date"))
	assert.False(t, strings.Contains(string(data), "rank"))

	data, err = json.Marshal(&ExtendedIssue{Issue: Issue{ID: "a", TaskMeta: TaskMeta{DueDate: "2026-12-25", Rank: "S"}}})
	require.NoError(t, err)
	assert.Contains(t, string(data), `"due_date":"2026-12-25"`)
	assert.Contains(t, string(data), `"rank":"S"`)
}

func TestAddRequestMeta(t *testing.T) {
	req, err := GetAddIssuePayloadFromJSON(strings.NewReader(`{"message":"m","due_date":"2026-12-25","due_time":"18:00","rank":"A"}`))
	require.NoError(t, err)
	require.NoError(t, req.IsValid())
	assert.Equal(t, TaskMeta{DueDate: "2026-12-25", DueTime: "18:00", Rank: "A"}, req.TaskMeta)

	req, err = GetAddIssuePayloadFromJSON(strings.NewReader(`{"message":"m","rank":"Q"}`))
	require.NoError(t, err)
	assert.Error(t, req.IsValid())
}

func TestEditRequestMeta(t *testing.T) {
	req, err := GetEditIssuePayloadFromJSON(strings.NewReader(`{"id":"a","message":"m"}`))
	require.NoError(t, err)
	require.NoError(t, req.IsValid())
	assert.Nil(t, req.Meta(), "a request without the fields keeps the current values")

	req, err = GetEditIssuePayloadFromJSON(strings.NewReader(`{"id":"a","message":"m","due_date":"","due_time":"","rank":""}`))
	require.NoError(t, err)
	require.NoError(t, req.IsValid())
	require.NotNil(t, req.Meta())
	assert.Equal(t, TaskMeta{}, *req.Meta(), "empty values clear them")

	req, err = GetEditIssuePayloadFromJSON(strings.NewReader(`{"id":"a","message":"m","due_date":"bad"}`))
	require.NoError(t, err)
	assert.Error(t, req.IsValid())
}

func TestRankSettingsUnmarshal(t *testing.T) {
	var cfg configuration
	raw := `{"rank_settings":"{\"enabled\":[\"A\",\"S\",\"H\"],\"colors\":{\"S\":\"#FF0000\",\"A\":\"red\",\"H\":\"#000000\"}}"}`
	require.NoError(t, json.Unmarshal([]byte(raw), &cfg))
	assert.Equal(t, []string{"S", "A"}, cfg.RankSettings.Enabled, "unknown ranks are dropped and the order is canonical")
	assert.Equal(t, map[string]string{"S": "#ff0000"}, cfg.RankSettings.Colors, "invalid colors are dropped")
	assert.Equal(t, []RankInfo{{Rank: "S", Color: "#ff0000"}, {Rank: "A"}}, cfg.RankSettings.clientRanks())

	// An object value works too, and broken or missing values give no ranks.
	cfg = configuration{}
	require.NoError(t, json.Unmarshal([]byte(`{"rank_settings":{"enabled":["B"]}}`), &cfg))
	assert.Equal(t, []string{"B"}, cfg.RankSettings.Enabled)

	for _, raw := range []string{`{}`, `{"rank_settings":null}`, `{"rank_settings":""}`, `{"rank_settings":"not json"}`} {
		cfg = configuration{}
		require.NoError(t, json.Unmarshal([]byte(raw), &cfg), raw)
		assert.Empty(t, cfg.RankSettings.clientRanks(), raw)
	}
}

func TestClientConfigIncludesRanks(t *testing.T) {
	cfg := &configuration{RankSettings: rankSettings{Enabled: []string{"S"}, Colors: map[string]string{"S": "#ff0000"}}}
	assert.Equal(t, []interface{}{map[string]interface{}{"rank": "S", "color": "#ff0000"}}, cfg.clientConfig()["ranks"])
	assert.Equal(t, map[string]interface{}{"S": "#ff0000"}, cfg.clientConfig()["rank_colors"])

	// The config is sent as a WebSocket payload over the plugin RPC with gob.
	payload := cfg.clientConfig()
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&payload))

	empty := &configuration{}
	assert.Equal(t, []interface{}{}, empty.clientConfig()["ranks"], "ranks is an empty list, not null")
	assert.Equal(t, map[string]interface{}{}, empty.clientConfig()["rank_colors"])

	p := &Plugin{}
	assert.False(t, p.hasClientConfigChanged(cfg, cfg.Clone()))
	other := cfg.Clone()
	other.RankSettings = rankSettings{Enabled: []string{"S", "A"}}
	assert.True(t, p.hasClientConfigChanged(cfg, other))
}

func TestListManagerKeepsMetaOnBothSides(t *testing.T) {
	const sender = "sender"
	const receiver = "receiver"
	meta := TaskMeta{DueDate: "2026-12-25", DueTime: "18:00", Rank: "S"}

	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, func() int { return 30 })

	receiverIssueID, _, err := lm.SendIssue(sender, receiver, "task", "", "", "", meta)
	require.NoError(t, err)

	in, err := lm.GetIssueList(receiver, InListKey)
	require.NoError(t, err)
	require.Len(t, in, 1)
	assert.Equal(t, meta, in[0].TaskMeta)
	out, err := lm.GetIssueList(sender, OutListKey)
	require.NoError(t, err)
	require.Len(t, out, 1)
	assert.Equal(t, meta, out[0].TaskMeta)

	// The receiver edits the rank and removes the time: both copies change.
	newMeta := TaskMeta{DueDate: "2026-12-26", Rank: "A"}
	result, err := lm.EditIssue(receiver, receiverIssueID, "task", "", &newMeta)
	require.NoError(t, err)
	assert.Equal(t, meta, result.OldMeta)
	assert.Equal(t, newMeta, result.Meta)
	out, _ = lm.GetIssueList(sender, OutListKey)
	assert.Equal(t, newMeta, out[0].TaskMeta)

	// An edit without meta keeps the current values.
	result, err = lm.EditIssue(receiver, receiverIssueID, "task2", "", nil)
	require.NoError(t, err)
	assert.Equal(t, newMeta, result.Meta)
	out, _ = lm.GetIssueList(sender, OutListKey)
	assert.Equal(t, newMeta, out[0].TaskMeta)

	// The history keeps the due date and rank.
	_, _, _, err = lm.CompleteIssue(receiver, receiverIssueID)
	require.NoError(t, err)
	entries := getHistory(t, lm, sender)
	require.Len(t, entries, 1)
	assert.Equal(t, newMeta, entries[0].TaskMeta)
}

func TestChangeAssignmentCopiesMeta(t *testing.T) {
	const owner = "owner"
	const receiver = "receiver"
	meta := TaskMeta{DueDate: "2026-12-25", Rank: "B"}

	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, func() int { return 30 })

	issue, err := lm.AddIssue(owner, "task", "", "", "", meta)
	require.NoError(t, err)
	_, _, receiverIssueID, _, err := lm.ChangeAssignment(issue.ID, owner, receiver)
	require.NoError(t, err)
	require.NotEmpty(t, receiverIssueID)

	in, err := lm.GetIssueList(receiver, InListKey)
	require.NoError(t, err)
	require.Len(t, in, 1)
	assert.Equal(t, meta, in[0].TaskMeta)
}
