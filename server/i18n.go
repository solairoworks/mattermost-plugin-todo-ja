package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"time"
)

const (
	localeEN = "en"
	localeJA = "ja"
)

//go:embed i18n/en.json i18n/ja.json
var i18nFS embed.FS

var translations map[string]map[string]string

func init() {
	translations = make(map[string]map[string]string)

	for _, locale := range []string{localeEN, localeJA} {
		data, err := i18nFS.ReadFile(fmt.Sprintf("i18n/%s.json", locale))
		if err != nil {
			continue
		}
		var dict map[string]string
		if err := json.Unmarshal(data, &dict); err == nil {
			translations[locale] = dict
		}
	}
}

func translate(locale, key string, args ...interface{}) string {
	targetLocale := localeEN
	if locale == localeJA {
		targetLocale = localeJA
	}

	tmpl, ok := translations[targetLocale][key]
	if !ok {
		tmpl, ok = translations[localeEN][key]
		if !ok {
			return key
		}
	}

	if len(args) > 0 {
		return fmt.Sprintf(tmpl, args...)
	}
	return tmpl
}

func formatIssueTime(locale string, unixMillis int64) string {
	t := time.Unix(unixMillis/1000, 0)
	if locale == localeJA {
		return t.Format("2006年1月2日 15:04")
	}
	return t.Format("January 2, 2006 at 15:04")
}

func (p *Plugin) getDefaultLocale() string {
	cfg := p.getConfiguration()
	if cfg != nil && cfg.DefaultLanguage == localeJA {
		return localeJA
	}
	return localeEN
}

func (p *Plugin) getUserLocale(userID string) string {
	if userID == "" || p.API == nil {
		return p.getDefaultLocale()
	}

	user, appErr := p.API.GetUser(userID)
	if appErr != nil || user == nil {
		return p.getDefaultLocale()
	}

	if user.Locale == localeJA {
		return localeJA
	}
	return localeEN
}

func (p *Plugin) localize(locale, key string, args ...interface{}) string {
	return translate(locale, key, args...)
}

func (p *Plugin) localizeForUser(userID, key string, args ...interface{}) string {
	return translate(p.getUserLocale(userID), key, args...)
}