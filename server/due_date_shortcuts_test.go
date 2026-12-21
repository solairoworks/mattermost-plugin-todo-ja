// Added in this fork: tests for the due date shortcut and business calendar settings.

package main

import (
	"bytes"
	"encoding/gob"
	"encoding/json"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDueDateShortcutsParsing(t *testing.T) {
	t.Run("missing or broken values show every button", func(t *testing.T) {
		for _, raw := range []string{`null`, `""`, `"not json"`, `42`, `{"a":1}`} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"due_date_shortcuts":`+raw+`}`), &cfg), raw)
			assert.Equal(t, dueDateShortcutKeys, cfg.DueDateShortcuts.resolved(), raw)
		}
	})

	t.Run("known keys are kept in display order", func(t *testing.T) {
		for _, raw := range []string{`"[\"tomorrow\",\"unknown\",\"today\"]"`, `["tomorrow","unknown","today"]`} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"due_date_shortcuts":`+raw+`}`), &cfg), raw)
			assert.Equal(t, []string{"today", "tomorrow"}, cfg.DueDateShortcuts.resolved(), raw)
		}
	})

	t.Run("an empty list hides every button", func(t *testing.T) {
		var cfg configuration
		require.NoError(t, json.Unmarshal([]byte(`{"due_date_shortcuts":"[]"}`), &cfg))
		assert.Equal(t, []string{}, cfg.DueDateShortcuts.resolved())
	})
}

func TestBusinessCalendarParsing(t *testing.T) {
	t.Run("missing values close Saturday and Sunday only", func(t *testing.T) {
		var cfg configuration
		require.NoError(t, json.Unmarshal([]byte(`{"business_calendar":""}`), &cfg))
		assert.Equal(t, map[string]interface{}{"closed_weekdays": []int{0, 6}, "week_end": weekEndBusinessDay, "holidays": []string{}}, cfg.BusinessCalendar.clientCalendar())
	})

	t.Run("invalid weekdays and dates are dropped, holidays are sorted and unique", func(t *testing.T) {
		raw := `{"closed_weekdays":[6,7,-1,0,6],"holidays":[` +
			`{"date":"2027-01-11","name":"Coming of Age Day"},{"date":"2027-02-30"},{"date":"x"},` +
			`{"date":"2027-01-01","name":" New Year "},{"date":"2027-01-01","name":"dup"}]}`
		var cfg configuration
		require.NoError(t, json.Unmarshal([]byte(`{"business_calendar":`+string(mustJSON(t, raw))+`}`), &cfg))
		assert.Equal(t, []int{0, 6}, cfg.BusinessCalendar.ClosedWeekdays)
		assert.Equal(t, []holiday{{Date: "2027-01-01", Name: "New Year"}, {Date: "2027-01-11", Name: "Coming of Age Day"}}, cfg.BusinessCalendar.Holidays)
	})

	t.Run("week end rule", func(t *testing.T) {
		for raw, want := range map[string]string{`"saturday"`: weekEndSaturday, `"sunday"`: weekEndSunday, `"friday"`: weekEndBusinessDay, `""`: weekEndBusinessDay} {
			var cfg configuration
			require.NoError(t, json.Unmarshal([]byte(`{"business_calendar":{"week_end":`+raw+`}}`), &cfg), raw)
			assert.Equal(t, want, cfg.BusinessCalendar.clientCalendar()["week_end"], raw)
		}
	})

	t.Run("no closed weekdays can be saved", func(t *testing.T) {
		var cfg configuration
		require.NoError(t, json.Unmarshal([]byte(`{"business_calendar":{"closed_weekdays":[]}}`), &cfg))
		assert.Equal(t, []int{}, cfg.BusinessCalendar.clientCalendar()["closed_weekdays"])
	})

	t.Run("long names are cut", func(t *testing.T) {
		var cfg configuration
		raw := `{"business_calendar":{"holidays":[{"date":"2027-05-03","name":"` + strings.Repeat("あ", 60) + `"}]}}`
		require.NoError(t, json.Unmarshal([]byte(raw), &cfg))
		assert.Equal(t, strings.Repeat("あ", maxHolidayNameLength), cfg.BusinessCalendar.Holidays[0].Name)
	})
}

func TestClientConfigIncludesDueDateShortcuts(t *testing.T) {
	cfg := &configuration{}
	require.NoError(t, json.Unmarshal([]byte(`{"due_date_shortcuts":["today"],"business_calendar":{"closed_weekdays":[0],"holidays":[{"date":"2027-01-01"}]}}`), cfg))
	payload := cfg.clientConfig()
	assert.Equal(t, []interface{}{"today"}, payload["due_date_shortcuts"])
	assert.Equal(t, map[string]interface{}{"closed_weekdays": []interface{}{float64(0)}, "week_end": weekEndBusinessDay, "holidays": []interface{}{"2027-01-01"}}, payload["business_calendar"])
	require.NoError(t, gob.NewEncoder(&bytes.Buffer{}).Encode(&payload))

	p := &Plugin{}
	assert.True(t, p.hasClientConfigChanged(&configuration{}, cfg))
	assert.False(t, p.hasClientConfigChanged(cfg, cfg.Clone()))
}

func mustJSON(t *testing.T, s string) []byte {
	data, err := json.Marshal(s)
	require.NoError(t, err)
	return data
}
