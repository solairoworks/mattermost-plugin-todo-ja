package main

import (
	"encoding/json"
	"io"

	"github.com/pkg/errors"
)

type TelemetryAPIRequest struct {
	Event      string
	Properties map[string]interface{}
}

func GetTelemetryPayloadFromJSON(data io.Reader) (*TelemetryAPIRequest, error) {
	body := &TelemetryAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (t *TelemetryAPIRequest) IsValid() error {
	if t == nil {
		return errors.New("invalid request body")
	}

	if t.Event == "" {
		return errors.New("event is required")
	}

	return nil
}

type AddAPIRequest struct {
	Message       string `json:"message"`
	PostPermalink string `json:"postPermalink"`
	Description   string `json:"description"`
	SendTo        string `json:"send_to"`
	PostID        string `json:"post_id"`
	// SendToList adds a separate todo for each of these usernames (added in this fork). When it is
	// set, SendTo is ignored.
	SendToList []string `json:"send_to_list"`
	// TaskMeta holds the optional due date, due time and rank (added in this fork)
	TaskMeta
}

func GetAddIssuePayloadFromJSON(data io.Reader) (*AddAPIRequest, error) {
	body := &AddAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (a *AddAPIRequest) IsValid() error {
	if a == nil {
		return errors.New("invalid request body")
	}

	if a.Message == "" {
		return errors.New("message is required")
	}

	meta, err := validMeta(a.TaskMeta)
	if err != nil {
		return err
	}
	a.TaskMeta = meta

	if len(a.SendToList) > 0 {
		list, err := uniqueUsernames(a.SendToList)
		if err != nil {
			return err
		}
		a.SendToList = list
	}

	return nil
}

// uniqueUsernames drops repeated usernames, so that nobody gets the same todo twice (added in this fork).
func uniqueUsernames(usernames []string) ([]string, error) {
	seen := map[string]bool{}
	unique := []string{}
	for _, username := range usernames {
		if username == "" {
			return nil, errors.New("an assignee has no username")
		}
		if !seen[username] {
			seen[username] = true
			unique = append(unique, username)
		}
	}
	if len(unique) > MaxBulkAssignees {
		return nil, errors.Errorf("a todo can be added for at most %d people at once", MaxBulkAssignees)
	}
	return unique, nil
}

type EditAPIRequest struct {
	ID          string `json:"id"`
	Message     string `json:"message"`
	Description string `json:"description"`
	// DueDate, DueTime and Rank are only changed when present in the request, so that an
	// older client that does not send them keeps the current values (added in this fork).
	DueDate *string `json:"due_date,omitempty"`
	DueTime *string `json:"due_time,omitempty"`
	Rank    *string `json:"rank,omitempty"`
}

// Meta returns the new due date, due time and rank of the request, or nil when the request
// does not change them.
func (e *EditAPIRequest) Meta() *TaskMeta {
	if e.DueDate == nil && e.DueTime == nil && e.Rank == nil {
		return nil
	}
	meta := TaskMeta{}
	if e.DueDate != nil {
		meta.DueDate = *e.DueDate
	}
	if e.DueTime != nil {
		meta.DueTime = *e.DueTime
	}
	if e.Rank != nil {
		meta.Rank = *e.Rank
	}
	return &meta
}

func GetEditIssuePayloadFromJSON(data io.Reader) (*EditAPIRequest, error) {
	body := &EditAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (e *EditAPIRequest) IsValid() error {
	if e == nil {
		return errors.New("invalid request body")
	}

	if e.ID == "" {
		return errors.New("id is required")
	}

	if meta := e.Meta(); meta != nil {
		if _, err := validMeta(*meta); err != nil {
			return err
		}
	}

	return nil
}

type ChangeAssignmentAPIRequest struct {
	ID     string `json:"id"`
	SendTo string `json:"send_to"`
}

func GetChangeAssignmentPayloadFromJSON(data io.Reader) (*ChangeAssignmentAPIRequest, error) {
	body := &ChangeAssignmentAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (c *ChangeAssignmentAPIRequest) IsValid() error {
	if c == nil {
		return errors.New("invalid request body")
	}

	if c.ID == "" {
		return errors.New("id is required")
	}

	if c.SendTo == "" {
		return errors.New("no user specified")
	}

	return nil
}

type AcceptAPIRequest struct {
	ID     string `json:"id"`
	PostID string `json:"post_id,omitempty"`
}

func GetAcceptRequestPayloadFromJSON(data io.Reader) (*AcceptAPIRequest, error) {
	body := &AcceptAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (a *AcceptAPIRequest) IsValid() error {
	if a == nil {
		return errors.New("invalid request body")
	}

	if a.ID == "" {
		return errors.New("id is required")
	}

	return nil
}

type DeclineAPIRequest struct {
	ID     string `json:"id"`
	PostID string `json:"post_id,omitempty"`
	// Reason is why the receiver declines the request (added in this fork).
	Reason string `json:"reason,omitempty"`
}

func GetDeclineRequestPayloadFromJSON(data io.Reader) (*DeclineAPIRequest, error) {
	body := &DeclineAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (d *DeclineAPIRequest) IsValid() error {
	if d == nil {
		return errors.New("invalid request body")
	}

	if d.ID == "" {
		return errors.New("id is required")
	}

	return nil
}

// CardFollowUpAPIRequest records how the requester answered a declined card
// (added in this fork). PostID is the Bot DM card post.
type CardFollowUpAPIRequest struct {
	PostID string `json:"post_id"`
	Action string `json:"action"`
}

func GetCardFollowUpRequestPayloadFromJSON(data io.Reader) (*CardFollowUpAPIRequest, error) {
	body := &CardFollowUpAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (c *CardFollowUpAPIRequest) IsValid() error {
	if c == nil {
		return errors.New("invalid request body")
	}

	if c.PostID == "" {
		return errors.New("post_id is required")
	}

	if c.Action != followUpReassign && c.Action != followUpAck {
		return errors.New("action must be reassign or ack")
	}

	return nil
}

type CompleteAPIRequest struct {
	ID string `json:"id"`
}

func GetCompleteIssuePayloadFromJSON(data io.Reader) (*CompleteAPIRequest, error) {
	body := &CompleteAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (c *CompleteAPIRequest) IsValid() error {
	if c == nil {
		return errors.New("invalid request body")
	}

	if c.ID == "" {
		return errors.New("id is required")
	}

	return nil
}

type RemoveAPIRequest struct {
	ID     string `json:"id"`
	PostID string `json:"post_id,omitempty"`
}

func GetRemoveIssuePayloadFromJSON(data io.Reader) (*RemoveAPIRequest, error) {
	body := &RemoveAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (r *RemoveAPIRequest) IsValid() error {
	if r == nil {
		return errors.New("invalid request body")
	}

	if r.ID == "" {
		return errors.New("id is required")
	}

	return nil
}

type BumpAPIRequest struct {
	ID string `json:"id"`
}

func GetBumpIssuePayloadFromJSON(data io.Reader) (*BumpAPIRequest, error) {
	body := &BumpAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (b *BumpAPIRequest) IsValid() error {
	if b == nil {
		return errors.New("invalid request body")
	}

	if b.ID == "" {
		return errors.New("id is required")
	}

	return nil
}

type HelpAPIRequest struct {
	ID string `json:"id"`
	// Comment tells the requester what the assignee needs help with (added in this fork).
	Comment string `json:"comment,omitempty"`
}

func GetHelpIssuePayloadFromJSON(data io.Reader) (*HelpAPIRequest, error) {
	body := &HelpAPIRequest{}
	if err := json.NewDecoder(data).Decode(&body); err != nil {
		return nil, err
	}

	return body, nil
}

func (h *HelpAPIRequest) IsValid() error {
	if h == nil {
		return errors.New("invalid request body")
	}

	if h.ID == "" {
		return errors.New("id is required")
	}

	return nil
}
