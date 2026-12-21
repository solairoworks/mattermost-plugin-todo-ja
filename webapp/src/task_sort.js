// Added in this fork: sort orders of the task lists, which order the user picked last, and which
// task rows are expanded.

import {getTaskMeta, parseDue} from './task_meta';

export const SORT_DUE = 'due';
export const SORT_ADDED = 'added';
export const SORT_CLOSED = 'closed';
export const SORT_CREATED = 'created';

// Sort orders offered for the open tasks and for the history / deleted tasks.
export const ACTIVE_SORTS = [SORT_DUE, SORT_ADDED];
export const HISTORY_SORTS = [SORT_CLOSED, SORT_CREATED];

const STORAGE_PREFIX = 'todo-ja.sort.';

function getStorage() {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch (e) {
        return null;
    }
}

// loadSort returns the sort order saved under name, or fallback when none is saved or the saved
// value is not one of allowed.
export function loadSort(name, allowed, fallback) {
    const storage = getStorage();
    if (!storage) {
        return fallback;
    }
    try {
        const value = storage.getItem(STORAGE_PREFIX + name);
        return allowed.includes(value) ? value : fallback;
    } catch (e) {
        return fallback;
    }
}

export function saveSort(name, value) {
    const storage = getStorage();
    if (!storage) {
        return;
    }
    try {
        storage.setItem(STORAGE_PREFIX + name, value);
    } catch (e) {
        // The order is only a convenience; ignore storage that is full or blocked.
    }
}

function dueTime(issue) {
    const meta = getTaskMeta(issue);
    const due = parseDue(meta.dueDate, meta.dueTime);
    return due ? due.getTime() : null;
}

// sortIssues orders open tasks. SORT_DUE puts the earliest due date first and tasks without a due
// date last; ties and SORT_ADDED keep the order the server sent (the order of the list).
export function sortIssues(issues, mode) {
    const list = [...(issues || [])];
    if (mode !== SORT_DUE) {
        return list;
    }

    return list.
        map((issue, index) => ({issue, index, due: dueTime(issue)})).
        sort((a, b) => {
            if (a.due === b.due) {
                return a.index - b.index;
            }
            if (a.due === null) {
                return 1;
            }
            if (b.due === null) {
                return -1;
            }
            return a.due - b.due;
        }).
        map((item) => item.issue);
}

// sortHistory orders history entries, newest first: by the time they were closed (SORT_CLOSED) or
// by the time they were added (SORT_CREATED).
export function sortHistory(entries, mode) {
    const key = mode === SORT_CREATED ? 'create_at' : 'closed_at';
    return [...(entries || [])].
        map((entry, index) => ({entry, index})).
        sort((a, b) => ((b.entry[key] || 0) - (a.entry[key] || 0)) || (a.index - b.index)).
        map((item) => item.entry);
}

// The expanded rows. Normally one row is open at a time; after "expand all" (all: true) rows are
// opened and closed one by one.
export const NOTHING_EXPANDED = {ids: [], all: false};

export function toggleExpanded(state, id) {
    const open = state.ids.includes(id);
    if (state.all) {
        return {all: true, ids: open ? state.ids.filter((item) => item !== id) : [...state.ids, id]};
    }
    return {all: false, ids: open ? [] : [id]};
}

export function expandAll(ids) {
    return {all: true, ids: [...ids]};
}

export function areAllExpanded(state, ids) {
    return ids.length > 0 && ids.every((id) => state.ids.includes(id));
}

// toggleAll opens every row, or closes every row when all of them are open already.
export function toggleAll(state, ids) {
    return areAllExpanded(state, ids) ? NOTHING_EXPANDED : expandAll(ids);
}
