package main

import (
	"encoding/json"
	"reflect"
	"strconv"
	"strings"

	"github.com/mattermost/mattermost/server/public/pluginapi/experimental/bot/logger"
	"github.com/mattermost/mattermost/server/public/pluginapi/experimental/telemetry"
	"github.com/pkg/errors"
)

// configuration captures the plugin's external configuration as exposed in the Mattermost server
// configuration, as well as values computed from the configuration. Any public fields will be
// deserialized from the Mattermost server configuration in OnConfigurationChange.
//
// As plugins are inherently concurrent (hooks being called asynchronously), and the plugin
// configuration can change at any time, access to the configuration must be synchronized. The
// strategy used in this plugin is to guard a pointer to the configuration, and clone the entire
// struct whenever it changes. You may replace this with whatever strategy you choose.
//
// If you add non-reference types to your configuration struct, be sure to rewrite Clone as a deep
// copy appropriate for your types.
type configuration struct {
	HideTeamSidebar      bool          `json:"hide_team_sidebar"`
	DefaultLanguage      string        `json:"default_language"`
	HistoryRetentionDays retentionDays `json:"history_retention_days"`
	// RankSettings holds the usable ranks and their text colors (added in this fork).
	RankSettings rankSettings `json:"rank_settings"`
	// DueColorSettings holds the colors of the due date labels (added in this fork).
	DueColorSettings dueColorSettings `json:"due_color_settings"`
	// DueTimeShortcuts holds the times of the due time shortcut buttons (added in this fork).
	DueTimeShortcuts dueTimeShortcuts `json:"due_time_shortcuts"`
	// DueDateShortcuts holds the due date buttons to show (added in this fork).
	DueDateShortcuts dueDateShortcuts `json:"due_date_shortcuts"`
	// BusinessCalendar holds the closed weekdays and the holidays (added in this fork).
	BusinessCalendar businessCalendar `json:"business_calendar"`
	// RequireHelpComment and RequireDeclineReason make the comment of a help request and the
	// reason for declining a request mandatory (added in this fork).
	RequireHelpComment   bool `json:"require_help_comment"`
	RequireDeclineReason bool `json:"require_decline_reason"`
}

// retentionDays holds the history retention period in days. It accepts both JSON numbers and
// numeric strings, since the System Console may store the value either way, and remembers whether
// the value was set at all so that the default can be applied when it is missing.
type retentionDays struct {
	Value int
	Set   bool
}

func (r *retentionDays) UnmarshalJSON(data []byte) error {
	raw := strings.TrimSpace(string(data))
	if raw == "" || raw == "null" {
		*r = retentionDays{}
		return nil
	}

	var str string
	if err := json.Unmarshal(data, &str); err == nil {
		str = strings.TrimSpace(str)
		if str == "" {
			*r = retentionDays{}
			return nil
		}
		raw = str
	}

	f, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return errors.Errorf("invalid history retention days: %s", raw)
	}
	*r = retentionDays{Value: int(f), Set: true}
	return nil
}

func (r retentionDays) MarshalJSON() ([]byte, error) {
	if !r.Set {
		return []byte("null"), nil
	}
	return json.Marshal(r.Value)
}

// GetHistoryRetentionDays returns the number of days the todo history is kept. 0 disables the history.
func (c *configuration) GetHistoryRetentionDays() int {
	if c == nil || !c.HistoryRetentionDays.Set {
		return DefaultHistoryRetentionDays
	}
	days := c.HistoryRetentionDays.Value
	if days < 0 {
		return 0
	}
	if days > MaxHistoryRetentionDays {
		return MaxHistoryRetentionDays
	}
	return days
}

// Clone shallow copies the configuration. Your implementation may require a deep copy if
// your configuration has reference types.
func (c *configuration) Clone() *configuration {
	var clone = *c
	return &clone
}

func (c *configuration) IsValid() error {
	if c.DefaultLanguage != "" && c.DefaultLanguage != localeEN && c.DefaultLanguage != localeJA {
		return errors.Errorf("unsupported default language: %s", c.DefaultLanguage)
	}
	if c.HistoryRetentionDays.Set && (c.HistoryRetentionDays.Value < 0 || c.HistoryRetentionDays.Value > MaxHistoryRetentionDays) {
		return errors.Errorf("history retention days must be between 0 and %d: %d", MaxHistoryRetentionDays, c.HistoryRetentionDays.Value)
	}
	return nil
}

// getConfiguration retrieves the active configuration under lock, making it safe to use
// concurrently. The active configuration may change underneath the client of this method, but
// the struct returned by this API call is considered immutable.
func (p *Plugin) getConfiguration() *configuration {
	p.configurationLock.RLock()
	defer p.configurationLock.RUnlock()

	if p.configuration == nil {
		return &configuration{
			DefaultLanguage: localeEN,
		}
	}

	return p.configuration
}

// setConfiguration replaces the active configuration under lock.
//
// Do not call setConfiguration while holding the configurationLock, as sync.Mutex is not
// reentrant. In particular, avoid using the plugin API entirely, as this may in turn trigger a
// hook back into the plugin. If that hook attempts to acquire this lock, a deadlock may occur.
//
// This method panics if setConfiguration is called with the existing configuration. This almost
// certainly means that the configuration was modified without being cloned and may result in
// an unsafe access.
func (p *Plugin) setConfiguration(configuration *configuration) {
	p.configurationLock.Lock()
	defer p.configurationLock.Unlock()

	if configuration != nil && p.configuration == configuration {
		// Ignore assignment if the configuration struct is empty. Go will optimize the
		// allocation for same to point at the same memory address, breaking the check
		// above.
		if reflect.ValueOf(*configuration).NumField() == 0 {
			return
		}

		panic("setConfiguration called with the existing configuration")
	}

	p.configuration = configuration
}

// Check whether client configuration are different
func (p *Plugin) hasClientConfigChanged(prev *configuration, current *configuration) bool {
	return prev == nil || prev.HideTeamSidebar != current.HideTeamSidebar || !reflect.DeepEqual(prev.RankSettings, current.RankSettings) || !reflect.DeepEqual(prev.DueColorSettings, current.DueColorSettings) ||
		!reflect.DeepEqual(prev.DueTimeShortcuts, current.DueTimeShortcuts) || !reflect.DeepEqual(prev.DueDateShortcuts, current.DueDateShortcuts) ||
		!reflect.DeepEqual(prev.BusinessCalendar, current.BusinessCalendar) ||
		prev.RequireHelpComment != current.RequireHelpComment || prev.RequireDeclineReason != current.RequireDeclineReason ||
		(prev.GetHistoryRetentionDays() > 0) != (current.GetHistoryRetentionDays() > 0)
}

// clientConfig is the part of the configuration the webapp needs. It is also sent as a WebSocket
// payload, so every value must be gob-encodable (see gobSafe).
func (c *configuration) clientConfig() map[string]interface{} {
	return map[string]interface{}{
		"hide_team_sidebar": c.HideTeamSidebar,
		"ranks":             gobSafe(c.RankSettings.clientRanks()),
		// rank_colors also covers ranks that are no longer enabled, so that todos that still
		// carry such a rank keep their color.
		"rank_colors": gobSafe(c.RankSettings.clientColors()),
		// due_colors holds the label colors of every due date band, defaults included.
		"due_colors": gobSafe(c.DueColorSettings.resolved()),
		// due_time_shortcuts holds the times of the four shortcut buttons ("" hides a button).
		"due_time_shortcuts": gobSafe(c.DueTimeShortcuts.resolved()),
		// due_date_shortcuts holds the keys of the due date buttons to show.
		"due_date_shortcuts": gobSafe(c.DueDateShortcuts.resolved()),
		// business_calendar holds the closed weekdays and the holiday dates.
		"business_calendar":      gobSafe(c.BusinessCalendar.clientCalendar()),
		"require_help_comment":   c.RequireHelpComment,
		"require_decline_reason": c.RequireDeclineReason,
		// history_enabled tells whether closed todos, and with them decline reasons, are kept.
		"history_enabled": c.GetHistoryRetentionDays() > 0,
	}
}

// OnConfigurationChange is invoked when configuration changes may have been made.
func (p *Plugin) OnConfigurationChange() error {
	var configuration = new(configuration)

	// Load the public configuration fields from the Mattermost server configuration.
	if err := p.API.LoadPluginConfiguration(configuration); err != nil {
		return errors.Wrap(err, "failed to load plugin configuration")
	}

	if configuration.DefaultLanguage == "" {
		configuration.DefaultLanguage = localeEN
	}

	if err := configuration.IsValid(); err != nil {
		return err
	}

	prevConfig := p.configuration
	shouldUpdateClient := p.hasClientConfigChanged(prevConfig, configuration)
	languageChanged := prevConfig == nil || prevConfig.DefaultLanguage != configuration.DefaultLanguage

	p.setConfiguration(configuration)

	// Dispatch WebSocket event to send all users updated client configs
	if shouldUpdateClient {
		p.sendConfigUpdateEvent()
	}

	// Re-register slash command immediately when default language changes after activation
	if languageChanged && p.BotUserID != "" {
		if err := p.API.RegisterCommand(p.getCommand()); err != nil {
			p.API.LogWarn("Failed to re-register command on configuration change", "error", err.Error())
		}
	}

	logger := logger.New(p.API)
	p.tracker = telemetry.NewTracker(p.telemetryClient, p.API.GetDiagnosticId(), p.API.GetServerVersion(), manifest.Id, manifest.Version, "todo", telemetry.NewTrackerConfig(p.API.GetConfig()), logger)

	return nil
}
