// Added in this fork: the System Console settings of the due date shortcut buttons and of the
// business calendar (closed weekdays and holidays) used to find the last business day.

package main

import (
	"encoding/json"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

// dueDateShortcutKeys lists every due date button, in the order they are shown. The webapp
// computes the dates; it must use the same keys (DUE_DATE_SHORTCUTS in webapp/src/due_shortcuts.js).
var dueDateShortcutKeys = []string{
	"today",
	"tomorrow",
	"this_week_end",
	"next_week",
	"next_week_end",
	"week_after_next",
	"this_month_business",
	"this_month_end",
	"next_month_business",
	"next_month_end",
	"this_year_business",
	"this_year_end",
	"fiscal_year_business",
	"fiscal_year_end",
}

// dueDateShortcuts holds the due date buttons an administrator chose to show. The value is stored
// as a JSON string (or array) of keys, e.g. ["today","tomorrow"]. While it has never been saved,
// every button is shown.
type dueDateShortcuts struct {
	Enabled []string
	Set     bool
}

func (d *dueDateShortcuts) UnmarshalJSON(data []byte) error {
	*d = dueDateShortcuts{}
	data, ok := unwrapJSONSetting(data)
	if !ok {
		return nil
	}

	var parsed []string
	if err := json.Unmarshal(data, &parsed); err != nil {
		// A broken value must not stop the plugin from loading its configuration.
		return nil
	}

	wanted := map[string]bool{}
	for _, key := range parsed {
		wanted[strings.TrimSpace(key)] = true
	}
	enabled := []string{}
	for _, key := range dueDateShortcutKeys {
		if wanted[key] {
			enabled = append(enabled, key)
		}
	}
	*d = dueDateShortcuts{Enabled: enabled, Set: true}
	return nil
}

// resolved returns the keys of the buttons to show, in display order.
func (d dueDateShortcuts) resolved() []string {
	if !d.Set {
		return append([]string(nil), dueDateShortcutKeys...)
	}
	return append([]string{}, d.Enabled...)
}

// maxHolidays caps the number of holidays kept, so that the client configuration stays small.
const maxHolidays = 2000

// maxHolidayNameLength caps the length of a holiday name, in characters.
const maxHolidayNameLength = 50

// defaultClosedWeekdays are Saturday and Sunday (time.Weekday values).
var defaultClosedWeekdays = []int{int(time.Sunday), int(time.Saturday)}

// Week end rules: which day "this week end" and "next week end" mean, in a week from Monday to
// Sunday. weekEndBusinessDay is the last business day of the week (usually Friday, Thursday when
// Friday is a holiday).
const (
	weekEndBusinessDay = "last_business_day"
	weekEndSaturday    = "saturday"
	weekEndSunday      = "sunday"
)

// holiday is one day off of the business calendar.
type holiday struct {
	Date string `json:"date"`
	Name string `json:"name,omitempty"`
}

// businessCalendar holds the weekdays the business is closed and the holidays. It is stored as a
// JSON string (or object) in the plugin setting, e.g.
// {"closed_weekdays":[0,6],"week_end":"last_business_day","holidays":[{"date":"2027-01-01","name":"New Year's Day"}]}.
type businessCalendar struct {
	ClosedWeekdays []int
	WeekEnd        string
	Holidays       []holiday
	Set            bool
}

func (b *businessCalendar) UnmarshalJSON(data []byte) error {
	*b = businessCalendar{}
	data, ok := unwrapJSONSetting(data)
	if !ok {
		return nil
	}

	var parsed struct {
		ClosedWeekdays []int     `json:"closed_weekdays"`
		WeekEnd        string    `json:"week_end"`
		Holidays       []holiday `json:"holidays"`
	}
	if err := json.Unmarshal(data, &parsed); err != nil {
		return nil
	}

	closed := map[int]bool{}
	for _, day := range parsed.ClosedWeekdays {
		if day >= 0 && day <= 6 {
			closed[day] = true
		}
	}
	weekdays := []int{}
	for day := 0; day <= 6; day++ {
		if closed[day] {
			weekdays = append(weekdays, day)
		}
	}

	seen := map[string]bool{}
	holidays := []holiday{}
	for _, h := range parsed.Holidays {
		date := strings.TrimSpace(h.Date)
		if _, err := time.Parse(dueDateLayout, date); err != nil || seen[date] {
			continue
		}
		seen[date] = true
		holidays = append(holidays, holiday{Date: date, Name: truncateRunes(strings.TrimSpace(h.Name), maxHolidayNameLength)})
	}
	sort.Slice(holidays, func(i, j int) bool { return holidays[i].Date < holidays[j].Date })
	if len(holidays) > maxHolidays {
		holidays = holidays[:maxHolidays]
	}

	weekEnd := strings.TrimSpace(parsed.WeekEnd)
	if weekEnd != weekEndSaturday && weekEnd != weekEndSunday {
		weekEnd = weekEndBusinessDay
	}

	*b = businessCalendar{ClosedWeekdays: weekdays, WeekEnd: weekEnd, Holidays: holidays, Set: true}
	return nil
}

// clientCalendar is what the webapp needs: the closed weekdays, the week end rule and the holiday
// dates.
func (b businessCalendar) clientCalendar() map[string]interface{} {
	weekdays := defaultClosedWeekdays
	weekEnd := weekEndBusinessDay
	if b.Set {
		weekdays = b.ClosedWeekdays
		weekEnd = b.WeekEnd
	}
	dates := make([]string, 0, len(b.Holidays))
	for _, h := range b.Holidays {
		dates = append(dates, h.Date)
	}
	return map[string]interface{}{
		"closed_weekdays": append([]int{}, weekdays...),
		"week_end":        weekEnd,
		"holidays":        dates,
	}
}

// unwrapJSONSetting returns the JSON held by a setting that is stored either as a JSON string or
// as the JSON value itself. ok is false when the setting is empty.
func unwrapJSONSetting(data []byte) (out []byte, ok bool) {
	if raw := strings.TrimSpace(string(data)); raw == "" || raw == jsonNull {
		return nil, false
	}
	var str string
	if err := json.Unmarshal(data, &str); err == nil {
		str = strings.TrimSpace(str)
		if str == "" {
			return nil, false
		}
		return []byte(str), true
	}
	return data, true
}

func truncateRunes(s string, limit int) string {
	if utf8.RuneCountInString(s) <= limit {
		return s
	}
	return string([]rune(s)[:limit])
}
