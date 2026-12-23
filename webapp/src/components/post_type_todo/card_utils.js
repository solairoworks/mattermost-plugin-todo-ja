// Added in this fork: helpers for the notification card (title, description, relation and, when
// set, the due date and rank).

import {formatTaskId, getTaskMeta} from '../../task_meta';

export const RELATION_NONE = 'none';
export const RELATION_OWN = 'own';
export const RELATION_PAIR = 'pair';

// getCardRelation tells how the third row of a card is shown: nothing for
// old posts without requester/assignee, "own todo" when nobody else is
// involved, and "requester → assignee" otherwise.
export function getCardRelation(requester, assignee) {
    if (!requester && !assignee) {
        return RELATION_NONE;
    }
    if (!requester || !assignee || requester === assignee) {
        return RELATION_OWN;
    }
    return RELATION_PAIR;
}

function asText(value) {
    return typeof value === 'string' ? value : '';
}

// The receivers of a card that announces a task sent to several people.
function toAssignees(list) {
    return (Array.isArray(list) ? list : []).
        filter((item) => item && asText(item.username)).
        map((item) => ({username: item.username, taskId: formatTaskId(item.number)}));
}

function toTask(source, index) {
    const data = source || {};
    return {
        key: `task-${index}`,
        taskId: formatTaskId(data.number),
        todo: asText(data.todo),
        description: asText(data.description),
        requester: asText(data.requester),
        assignee: asText(data.assignee),
        assignees: toAssignees(data.assignees),
        postPermalink: asText(data.postPermalink),
        comment: asText(data.comment),
        declineReason: asText(data.declineReason),
        meta: getTaskMeta(data),
    };
}

// getCardTasks returns the todos shown in a card: the list of a reminder
// card, or the single todo of any other card.
export function getCardTasks(propsData, cardType) {
    const data = propsData || {};
    if (cardType === 'reminder') {
        return Array.isArray(data.tasks) ? data.tasks.filter(Boolean).map((task, index) => toTask(task, index)) : [];
    }
    return [toTask(data, 0)];
}

// isChanged reports whether an edit card should show "old → new" for a value.
export function isChanged(oldValue, newValue) {
    return Boolean(oldValue) && oldValue !== newValue;
}

// buildReassignPrefill turns a declined task (a task of getCardTasks) into the values that fill
// the new task form (added in this fork). A rank that is no longer enabled is dropped.
export function buildReassignPrefill(task, enabledRanks) {
    const meta = task.meta || {dueDate: '', dueTime: '', rank: ''};
    const rankEnabled = (enabledRanks || []).some((item) => item.rank === meta.rank);
    return {
        message: task.todo,
        description: task.description,
        postPermalink: task.postPermalink,
        meta: {
            dueDate: meta.dueDate,
            dueTime: meta.dueTime,
            rank: rankEnabled ? meta.rank : '',
        },
    };
}
