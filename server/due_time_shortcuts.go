// Added in this fork: the System Console setting of the due time shortcut buttons shown under the
// due time input of the task form.

package main

import (
	"encoding/json"
	"regexp"
	"strings"
)

// dueTimeShortcutCount is the number of time buttons an administrator can set. The "no time"
// button is always shown in addition to them.
const dueTimeShortcutCount = 4

// defaultDueTimeShortcuts are used while the setting has never been saved.
var defaultDueTimeShortcuts = []string{"09:00", "12:00", "15:00", "18:00"}

var dueTimeShortcutPattern = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)

// dueTimeShortcuts holds the times of the shortcut buttons (HH:MM). An empty slot hides its
// button. The value is stored as a JSON string (or array) in the plugin setting, e.g.
// ["09:00","12:00","",""].
type dueTimeShortcuts struct {
	Times []string
	Set   bool
}

func (d *dueTimeShortcuts) UnmarshalJSON(data []byte) error {
	*d = dueTimeShortcuts{}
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

	var parsed []string
	if err := json.Unmarshal(data, &parsed); err != nil {
		// A broken value must not stop the plugin from loading its configuration.
		return nil
	}

	times := make([]string, dueTimeShortcutCount)
	for i := 0; i < dueTimeShortcutCount && i < len(parsed); i++ {
		if value := strings.TrimSpace(parsed[i]); dueTimeShortcutPattern.MatchString(value) {
			times[i] = value
		}
	}
	*d = dueTimeShortcuts{Times: times, Set: true}
	return nil
}

// resolved returns the times of the four slots, with the defaults when the setting is not set.
// An empty string means that the slot has no button.
func (d dueTimeShortcuts) resolved() []string {
	if !d.Set {
		return append([]string(nil), defaultDueTimeShortcuts...)
	}
	return append([]string(nil), d.Times...)
}
