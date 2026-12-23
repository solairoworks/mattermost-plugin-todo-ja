// Added in this fork: helpers for the due date / time and rank of a task.

export const ALL_RANKS = ['SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'X', 'Y', 'Z'];

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})$/;
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function asText(value) {
    return typeof value === 'string' ? value : '';
}

// formatTaskId turns the number of a task into its task ID, e.g. "T-128". It returns an empty
// string for a task made before task IDs existed.
export function formatTaskId(number) {
    return Number.isInteger(number) && number > 0 ? `T-${number}` : '';
}

// getTaskMeta reads the due date, due time and rank from an issue, a history entry or the props
// of a card post. The server sends snake_case keys for issues and camelCase keys for card props.
export function getTaskMeta(source) {
    const data = source || {};
    const dueDate = asText(data.due_date || data.dueDate);
    return {
        dueDate,
        dueTime: dueDate ? asText(data.due_time || data.dueTime) : '',
        rank: asText(data.rank),
    };
}

// getOldTaskMeta reads the values before an edit from the props of an edit card.
export function getOldTaskMeta(source) {
    const data = source || {};
    return getTaskMeta({
        due_date: data.oldDueDate,
        due_time: data.oldDueTime,
        rank: data.oldRank,
    });
}

export function hasTaskMeta(meta) {
    return Boolean(meta && (meta.dueDate || meta.rank));
}

// parseDue turns a due date (YYYY-MM-DD) and an optional time (HH:MM) into a local Date.
// A date without a time is the end of that day. It returns null for a missing or invalid date.
export function parseDue(dueDate, dueTime) {
    const dateMatch = DATE_PATTERN.exec(dueDate || '');
    if (!dateMatch) {
        return null;
    }
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]) - 1;
    const day = Number(dateMatch[3]);

    const timeMatch = TIME_PATTERN.exec(dueTime || '');
    const result = timeMatch ? new Date(year, month, day, Number(timeMatch[1]), Number(timeMatch[2]), 0, 0) : new Date(year, month, day, 23, 59, 59, 999);

    // Reject dates such as 2026-02-31 that JavaScript would roll over.
    if (result.getFullYear() !== year || result.getMonth() !== month || result.getDate() !== day) {
        return null;
    }
    return result;
}

// isPastDue tells whether the due date / time has already passed. Without a time, the whole due
// day still counts as not past.
export function isPastDue(dueDate, dueTime, now = new Date()) {
    const due = parseDue(dueDate, dueTime);
    return due !== null && due.getTime() < now.getTime();
}

// formatDue renders the due date and time with the weekday, e.g. "2026年12月25日(金) 18:00" or
// "Fri, December 25, 2026 18:00".
export function formatDue(locale, dueDate, dueTime) {
    const match = DATE_PATTERN.exec(dueDate || '');
    if (!match) {
        return '';
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const weekday = new Date(year, month - 1, day).getDay();
    const date = locale === 'ja' ? `${year}年${month}月${day}日(${WEEKDAYS_JA[weekday]})` : `${WEEKDAYS_EN[weekday]}, ${MONTHS_EN[month - 1] || ''} ${day}, ${year}`;
    return TIME_PATTERN.test(dueTime || '') ? `${date} ${dueTime}` : date;
}

// getRankColor returns the configured text color of a rank, or '' when none is set.
export function getRankColor(rankColors, rank) {
    const color = rankColors && rankColors[rank];
    return typeof color === 'string' && COLOR_PATTERN.test(color) ? color : '';
}

// rankOptions lists the ranks that can be picked for a task: the enabled ranks, plus the current
// rank of the task even when it is no longer enabled.
export function rankOptions(enabledRanks, currentRank) {
    const options = (enabledRanks || []).map((item) => ({rank: item.rank, retired: false}));
    if (currentRank && !options.some((option) => option.rank === currentRank)) {
        options.push({rank: currentRank, retired: true});
    }
    return options;
}

// Due time shortcut buttons (added in this fork). Must match defaultDueTimeShortcuts in
// server/due_time_shortcuts.go.
export const DUE_TIME_SHORTCUT_COUNT = 4;
export const DEFAULT_DUE_TIME_SHORTCUTS = ['09:00', '12:00', '15:00', '18:00'];
const SHORTCUT_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

// normalizeDueTimeShortcuts turns a list of times into the four slots. Invalid or missing times
// give an empty slot, which has no button. A value that is not a list gives the defaults.
export function normalizeDueTimeShortcuts(list) {
    if (!Array.isArray(list)) {
        return [...DEFAULT_DUE_TIME_SHORTCUTS];
    }
    const slots = [];
    for (let i = 0; i < DUE_TIME_SHORTCUT_COUNT; i++) {
        const time = typeof list[i] === 'string' ? list[i].trim() : '';
        slots.push(SHORTCUT_TIME_PATTERN.test(time) ? time : '');
    }
    return slots;
}
