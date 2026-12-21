// Added in this fork: tests for the due time shortcut setting.

package main

import (
	"bytes"
	"encoding/gob"
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDueTimeShortcutsParsing(t *testing.T) {
	t.Run("missing or broken values use the defaults", func(t *testing.T) {
		for _, raw := range []string{`null`, `""`, `"not json"`, `42`, `{"a":1}`} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"due_time_shortcuts":`+raw+`}`), &cfg), raw)
			assert.Equal(t, defaultDueTimeShortcuts, cfg.DueTimeShortcuts.resolved(), raw)
		}
	})

	t.Run("stored JSON string and array are both accepted", func(t *testing.T) {
		for _, raw := range []string{
			`"[\"08:30\",\"13:00\",\"17:45\",\"19:00\"]"`,
			`["08:30","13:00","17:45","19:00"]`,
		} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"due_time_shortcuts":`+raw+`}`), &cfg), raw)
			assert.Equal(t, []string{"08:30", "13:00", "17:45", "19:00"}, cfg.DueTimeShortcuts.resolved(), raw)
		}
	})

	t.Run("empty and invalid slots hide their button, extra slots are ignored", func(t *testing.T) {
		var cfg configuration
		raw := `{"due_time_shortcuts":["", "9:00", "24:00", "10:00", "11:00"]}`
		require.NoError(t, json.Unmarshal([]byte(raw), &cfg))
		assert.Equal(t, []string{"", "", "", "10:00"}, cfg.DueTimeShortcuts.resolved())

		require.NoError(t, json.Unmarshal([]byte(`{"due_time_shortcuts":["07:00"]}`), &cfg))
		assert.Equal(t, []string{"07:00", "", "", ""}, cfg.DueTimeShortcuts.resolved())
	})
}

func TestClientConfigIncludesDueTimeShortcuts(t *testing.T) {
	empty := &configuration{}
	payload := empty.clientConfig()
	assert.Equal(t, []interface{}{"09:00", "12:00", "15:00", "18:00"}, payload["due_time_shortcuts"])
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&payload))

	cfg := &configuration{}
	require.NoError(t, json.Unmarshal([]byte(`{"due_time_shortcuts":["10:00","",""]}`), cfg))
	p := &Plugin{}
	assert.True(t, p.hasClientConfigChanged(empty, cfg))
	assert.False(t, p.hasClientConfigChanged(cfg, cfg.Clone()))
}
