// Added in this fork: the System Console setting of the colors of the due date labels shown in
// the task lists.

package main

import (
	"encoding/json"
	"strings"
)

// Due date bands, from the most to the least urgent. The webapp picks the first band that
// matches the due date of a task, so a task due today is "today" even in the current month.
const (
	dueBandExpired    = "expired"
	dueBandToday      = "today"
	dueBandTomorrow   = "tomorrow"
	dueBandDayAfter   = "day_after"
	dueBandWithin7    = "within_7_days"
	dueBandThisMonth  = "this_month"
	dueBandDefaultAll = "default"
)

var dueBands = []string{dueBandExpired, dueBandToday, dueBandTomorrow, dueBandDayAfter, dueBandWithin7, dueBandThisMonth, dueBandDefaultAll}

// dueColor is the text color and the background color of a due date label (#RRGGBB).
type dueColor struct {
	Color      string `json:"color,omitempty"`
	Background string `json:"background,omitempty"`
}

// defaultDueColors must match DEFAULT_DUE_COLORS in webapp/src/due_bands.js.
var defaultDueColors = map[string]dueColor{
	dueBandExpired:    {Color: "#c62828", Background: "#fde5e5"},
	dueBandToday:      {Color: "#c2410c", Background: "#ffe6d5"},
	dueBandTomorrow:   {Color: "#b45309", Background: "#fff0d6"},
	dueBandDayAfter:   {Color: "#8a6d00", Background: "#fdf6c3"},
	dueBandWithin7:    {Color: "#4d6100", Background: "#eef5d6"},
	dueBandThisMonth:  {Color: "#475569", Background: "#e7ecf3"},
	dueBandDefaultAll: {Color: "#4b5160", Background: "#eceef1"},
}

// dueColorSettings holds the colors an administrator changed. A band or a color that is not set
// uses the default. The value is stored as a JSON string (or object) in the plugin setting, e.g.
// {"expired": {"color": "#ff0000", "background": "#ffeeee"}}.
type dueColorSettings struct {
	Colors map[string]dueColor
}

func (d *dueColorSettings) UnmarshalJSON(data []byte) error {
	*d = dueColorSettings{}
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

	var parsed map[string]dueColor
	if err := json.Unmarshal(data, &parsed); err != nil {
		// A broken value must not stop the plugin from loading its configuration.
		return nil
	}
	*d = dueColorSettings{Colors: parsed}.sanitized()
	return nil
}

// sanitized keeps only known bands and valid #RRGGBB colors.
func (d dueColorSettings) sanitized() dueColorSettings {
	out := dueColorSettings{Colors: map[string]dueColor{}}
	for _, band := range dueBands {
		c := d.Colors[band]
		kept := dueColor{}
		if color := strings.TrimSpace(c.Color); hexColorPattern.MatchString(color) {
			kept.Color = strings.ToLower(color)
		}
		if background := strings.TrimSpace(c.Background); hexColorPattern.MatchString(background) {
			kept.Background = strings.ToLower(background)
		}
		if kept != (dueColor{}) {
			out.Colors[band] = kept
		}
	}
	return out
}

// resolved returns the colors of every band, with the defaults filled in.
func (d dueColorSettings) resolved() map[string]dueColor {
	out := make(map[string]dueColor, len(dueBands))
	for _, band := range dueBands {
		c := defaultDueColors[band]
		if custom, ok := d.Colors[band]; ok {
			if custom.Color != "" {
				c.Color = custom.Color
			}
			if custom.Background != "" {
				c.Background = custom.Background
			}
		}
		out[band] = c
	}
	return out
}
