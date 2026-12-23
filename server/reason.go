// Added in this fork: the comment of a help request and the reason for declining a request.

package main

import (
	"strings"
	"unicode/utf8"

	"github.com/pkg/errors"
)

// MaxReasonLength is the longest comment or reason, in characters. The webapp uses the same value.
const MaxReasonLength = 500

var errReasonRequired = errors.New("a comment or reason is required")

// checkReason trims a comment or reason typed by a user. required rejects an empty one.
func checkReason(text string, required bool) (string, error) {
	text = strings.TrimSpace(strings.ReplaceAll(text, "\r\n", "\n"))
	if required && text == "" {
		return "", errReasonRequired
	}
	if utf8.RuneCountInString(text) > MaxReasonLength {
		return "", errors.Errorf("must be %d characters or fewer", MaxReasonLength)
	}
	return text, nil
}
