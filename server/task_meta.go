// Added in this fork: due date / time and rank of a todo.

package main

import (
	"encoding/json"
	"regexp"
	"strings"
	"time"

	"github.com/pkg/errors"
)

const (
	dueDateLayout = "2006-01-02"
	dueTimeLayout = "15:04"

	jsonNull = "null"
)

// allRanks lists every rank an administrator can enable, from the highest to the lowest.
var allRanks = []string{"SSS", "SS", "S", "A", "B", "C", "D", "E", "F", "G", "X", "Y", "Z"}

// jaWeekdays are the Japanese short names of the weekdays, from Sunday.
var jaWeekdays = [...]string{"日", "月", "火", "水", "木", "金", "土"}

var hexColorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

// TaskMeta holds the optional due date, due time and rank of a todo. DueTime is only meaningful
// when DueDate is set; an empty DueTime means "no time".
type TaskMeta struct {
	DueDate string `json:"due_date,omitempty"`
	DueTime string `json:"due_time,omitempty"`
	Rank    string `json:"rank,omitempty"`
}

// IsEmpty reports whether neither a due date nor a rank is set.
func (m TaskMeta) IsEmpty() bool {
	return m.DueDate == "" && m.Rank == ""
}

func isKnownRank(rank string) bool {
	for _, r := range allRanks {
		if r == rank {
			return true
		}
	}
	return false
}

// normalized trims the values and drops a due time that has no due date.
func (m TaskMeta) normalized() TaskMeta {
	m.DueDate = strings.TrimSpace(m.DueDate)
	m.DueTime = strings.TrimSpace(m.DueTime)
	m.Rank = strings.TrimSpace(m.Rank)
	if m.DueDate == "" {
		m.DueTime = ""
	}
	return m
}

// Validate checks the format of the due date, due time and rank. A past due date is allowed:
// the webapp only warns about it.
func (m TaskMeta) Validate() error {
	if m.DueDate != "" {
		if _, err := time.Parse(dueDateLayout, m.DueDate); err != nil {
			return errors.Errorf("invalid due date: %s", m.DueDate)
		}
	}
	if m.DueTime != "" {
		if m.DueDate == "" {
			return errors.New("due time requires a due date")
		}
		if _, err := time.Parse(dueTimeLayout, m.DueTime); err != nil {
			return errors.Errorf("invalid due time: %s", m.DueTime)
		}
	}
	if m.Rank != "" && !isKnownRank(m.Rank) {
		return errors.Errorf("invalid rank: %s", m.Rank)
	}
	return nil
}

// validMeta normalizes and validates the meta of a request.
func validMeta(m TaskMeta) (TaskMeta, error) {
	m = m.normalized()
	if err := m.Validate(); err != nil {
		return TaskMeta{}, err
	}
	return m, nil
}

// formatDue renders the due date and time for a card, e.g. "2026年12月25日(金) 18:00".
func formatDue(locale string, m TaskMeta) string {
	if m.DueDate == "" {
		return ""
	}
	date, err := time.Parse(dueDateLayout, m.DueDate)
	if err != nil {
		return m.DueDate
	}
	var text string
	if locale == localeJA {
		text = date.Format("2006年1月2日") + "(" + jaWeekdays[date.Weekday()] + ")"
	} else {
		text = date.Format("Mon, January 2, 2006")
	}
	if m.DueTime != "" {
		text += " " + m.DueTime
	}
	return text
}

// rankSettings is the System Console setting of the ranks: which ranks can be used and the text
// color of each. The value is stored as a JSON string (or object) in the plugin setting.
type rankSettings struct {
	Enabled []string          `json:"enabled"`
	Colors  map[string]string `json:"colors"`
}

func (r *rankSettings) UnmarshalJSON(data []byte) error {
	*r = rankSettings{}
	if raw := strings.TrimSpace(string(data)); raw == "" || raw == jsonNull {
		return nil
	}

	var str string
	if err := json.Unmarshal(data, &str); err == nil {
		str = strings.TrimSpace(str)
		if str == "" {
			return nil
		}
		data = []byte(str)
	}

	var parsed struct {
		Enabled []string          `json:"enabled"`
		Colors  map[string]string `json:"colors"`
	}
	if err := json.Unmarshal(data, &parsed); err != nil {
		// A broken value must not stop the plugin from loading its configuration.
		return nil
	}
	*r = rankSettings{Enabled: parsed.Enabled, Colors: parsed.Colors}.sanitized()
	return nil
}

// sanitized keeps only known ranks, in canonical order, and valid #RRGGBB colors.
func (r rankSettings) sanitized() rankSettings {
	enabled := map[string]bool{}
	for _, rank := range r.Enabled {
		enabled[strings.TrimSpace(rank)] = true
	}

	out := rankSettings{Colors: map[string]string{}}
	for _, rank := range allRanks {
		if enabled[rank] {
			out.Enabled = append(out.Enabled, rank)
		}
		if color := strings.TrimSpace(r.Colors[rank]); hexColorPattern.MatchString(color) {
			out.Colors[rank] = strings.ToLower(color)
		}
	}
	return out
}

// RankInfo is the rank list sent to the webapp.
type RankInfo struct {
	Rank  string `json:"rank"`
	Color string `json:"color,omitempty"`
}

// clientRanks returns the enabled ranks with their colors, in canonical order.
func (r rankSettings) clientRanks() []RankInfo {
	ranks := make([]RankInfo, 0, len(r.Enabled))
	for _, rank := range r.Enabled {
		ranks = append(ranks, RankInfo{Rank: rank, Color: r.Colors[rank]})
	}
	return ranks
}

// clientColors returns a copy of the configured rank colors (never nil).
func (r rankSettings) clientColors() map[string]string {
	colors := make(map[string]string, len(r.Colors))
	for rank, color := range r.Colors {
		colors[rank] = color
	}
	return colors
}

// gobSafe converts v into the generic JSON types (map[string]interface{}, []interface{}, string,
// float64, bool). Values put in a WebSocket payload or in post props are sent to the server over
// the plugin RPC with gob, which fails on types it does not know, such as []RankInfo or
// map[string]string, and a failed call breaks every later API call of the plugin.
func gobSafe(v interface{}) interface{} {
	data, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	var out interface{}
	if err := json.Unmarshal(data, &out); err != nil {
		return nil
	}
	return out
}
