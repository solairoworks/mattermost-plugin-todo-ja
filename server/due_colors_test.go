// Added in this fork: tests for the due date label colors and for the accept / edit records.

package main

import (
	"bytes"
	"encoding/gob"
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDueColorSettingsParsing(t *testing.T) {
	t.Run("missing or broken values use the defaults", func(t *testing.T) {
		for _, raw := range []string{`null`, `""`, `"not json"`, `"[1]"`, `42`} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"due_color_settings":`+raw+`}`), &cfg), raw)
			assert.Equal(t, defaultDueColors, cfg.DueColorSettings.resolved(), raw)
		}
	})

	t.Run("stored JSON string and object are both accepted", func(t *testing.T) {
		for _, raw := range []string{
			`"{\"today\":{\"color\":\"#AABBCC\",\"background\":\"#112233\"}}"`,
			`{"today":{"color":"#AABBCC","background":"#112233"}}`,
		} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"due_color_settings":`+raw+`}`), &cfg), raw)
			resolved := cfg.DueColorSettings.resolved()
			assert.Equal(t, dueColor{Color: "#aabbcc", Background: "#112233"}, resolved[dueBandToday], raw)
			assert.Equal(t, defaultDueColors[dueBandExpired], resolved[dueBandExpired], raw)
		}
	})

	t.Run("a single color falls back to the default for the other one", func(t *testing.T) {
		var cfg configuration
		require.NoError(t, json.Unmarshal([]byte(`{"due_color_settings":{"expired":{"color":"#000000"}}}`), &cfg))
		resolved := cfg.DueColorSettings.resolved()
		assert.Equal(t, dueColor{Color: "#000000", Background: defaultDueColors[dueBandExpired].Background}, resolved[dueBandExpired])
	})

	t.Run("unknown bands and invalid colors are dropped", func(t *testing.T) {
		var cfg configuration
		raw := `{"due_color_settings":{"soon":{"color":"#000000"},"tomorrow":{"color":"red","background":"#12345"}}}`
		require.NoError(t, json.Unmarshal([]byte(raw), &cfg))
		assert.Empty(t, cfg.DueColorSettings.Colors)
		assert.Equal(t, defaultDueColors, cfg.DueColorSettings.resolved())
	})
}

func TestClientConfigIncludesDueColors(t *testing.T) {
	empty := &configuration{}
	payload := empty.clientConfig()
	colors, ok := payload["due_colors"].(map[string]interface{})
	require.True(t, ok)
	assert.Len(t, colors, len(dueBands))
	assert.Equal(t, map[string]interface{}{"color": "#c62828", "background": "#fde5e5"}, colors[dueBandExpired])

	// The config is sent as a WebSocket payload over the plugin RPC with gob.
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&payload))

	cfg := &configuration{}
	require.NoError(t, json.Unmarshal([]byte(`{"due_color_settings":{"today":{"color":"#000000"}}}`), cfg))
	p := &Plugin{}
	assert.True(t, p.hasClientConfigChanged(empty, cfg))
	assert.False(t, p.hasClientConfigChanged(cfg, cfg.Clone()))
}

func TestAcceptAndEditAreRecorded(t *testing.T) {
	const sender = "sender"
	const receiver = "receiver"

	api, _ := newMemoryKVAPI(t)
	lm := NewListManager(api, func() int { return 30 })

	receiverIssueID, _, err := lm.SendIssue(sender, receiver, "task", "", "desc", "", TaskMeta{})
	require.NoError(t, err)

	in, err := lm.GetIssueList(receiver, InListKey)
	require.NoError(t, err)
	require.Len(t, in, 1)
	assert.Zero(t, in[0].AcceptAt, "not accepted yet")
	assert.Empty(t, in[0].EditedBy)

	_, _, _, err = lm.AcceptIssue(receiver, receiverIssueID)
	require.NoError(t, err)
	in, _ = lm.GetIssueList(receiver, InListKey)
	out, _ := lm.GetIssueList(sender, OutListKey)
	require.Len(t, out, 1)
	assert.NotZero(t, in[0].AcceptAt)
	assert.Equal(t, in[0].AcceptAt, out[0].AcceptAt, "both copies share the accept time")

	// Saving without a change is not an edit.
	_, err = lm.EditIssue(receiver, receiverIssueID, "task", "desc", nil)
	require.NoError(t, err)
	out, _ = lm.GetIssueList(sender, OutListKey)
	assert.Empty(t, out[0].EditedBy)
	assert.Zero(t, out[0].EditedAt)

	// A real edit records who edited it and when, on both copies.
	_, err = lm.EditIssue(receiver, receiverIssueID, "task", "new desc", nil)
	require.NoError(t, err)
	in, _ = lm.GetIssueList(receiver, InListKey)
	out, _ = lm.GetIssueList(sender, OutListKey)
	assert.NotEmpty(t, in[0].EditedBy)
	assert.NotZero(t, in[0].EditedAt)
	assert.Equal(t, in[0].EditedBy, out[0].EditedBy)
	assert.Equal(t, in[0].EditedAt, out[0].EditedAt)

	// The history keeps the records.
	_, _, _, err = lm.CompleteIssue(receiver, receiverIssueID)
	require.NoError(t, err)
	entries := getHistory(t, lm, sender)
	require.Len(t, entries, 1)
	assert.Equal(t, out[0].AcceptAt, entries[0].AcceptAt)
	assert.Equal(t, out[0].EditedBy, entries[0].EditedBy)
	assert.Equal(t, out[0].EditedAt, entries[0].EditedAt)
}
