// Added in this fork: day counting and date formatting for the task lists (days since a task was
// added, days until its due date, and the band of the due date label).

import {parseDue} from './task_meta';

// Due date bands, from the most to the least urgent. The first band that matches wins, so a task
// due today is "today" even though it is also within 7 days and within the month.
export const DUE_BANDS = ['expired', 'today', 'tomorrow', 'day_after', 'within_7_days', 'this_month', 'default'];

// Must match defaultDueColors in server/due_colors.go.
export const DEFAULT_DUE_COLORS = {
    expired: {color: '#c62828', background: '#fde5e5'},
    today: {color: '#c2410c', background: '#ffe6d5'},
    tomorrow: {color: '#b45309', background: '#fff0d6'},
    day_after: {color: '#8a6d00', background: '#fdf6c3'},
    within_7_days: {color: '#4d6100', background: '#eef5d6'},
    this_month: {color: '#475569', background: '#e7ecf3'},
    default: {color: '#4b5160', background: '#eceef1'},
};

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// resolveDueColors fills the colors an administrator did not set with the defaults. custom is the
// due_colors value sent by the server, which already holds every band.
export function resolveDueColors(custom) {
    const resolved = {};
    DUE_BANDS.forEach((band) => {
        const base = DEFAULT_DUE_COLORS[band];
        const own = custom && typeof custom[band] === 'object' && custom[band] ? custom[band] : {};
        resolved[band] = {
            color: COLOR_PATTERN.test(own.color || '') ? own.color : base.color,
            background: COLOR_PATTERN.test(own.background || '') ? own.background : base.background,
        };
    });
    return resolved;
}

// calendarDays counts the calendar days from one moment to another in local time, ignoring the
// time of day: 23:59 on the 20th to 00:01 on the 21st is 1 day.
export function calendarDays(from, to) {
    const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((end - start) / MS_PER_DAY);
}

// getDueBand tells how close a due date is: {band, days, overdueDays}. days is the number of
// calendar days until the due date (negative once past); overdueDays is the number of days past
// it, 0 for a due time that passed earlier today. It returns null without a valid due date.
export function getDueBand(dueDate, dueTime, now = new Date()) {
    const due = parseDue(dueDate, dueTime);
    if (!due) {
        return null;
    }

    const days = calendarDays(now, due);
    if (days < 0) {
        return {band: 'expired', days, overdueDays: -days};
    }
    if (days === 0) {
        if (dueTime && due.getTime() < now.getTime()) {
            return {band: 'expired', days, overdueDays: 0};
        }
        return {band: 'today', days, overdueDays: 0};
    }
    if (days === 1) {
        return {band: 'tomorrow', days, overdueDays: 0};
    }
    if (days === 2) {
        return {band: 'day_after', days, overdueDays: 0};
    }
    if (days <= 7) {
        return {band: 'within_7_days', days, overdueDays: 0};
    }
    if (due.getFullYear() === now.getFullYear() && due.getMonth() === now.getMonth()) {
        return {band: 'this_month', days, overdueDays: 0};
    }
    return {band: 'default', days, overdueDays: 0};
}

// formatDueLabel returns the text of the due date label, e.g. "2日超過", "明日まで", "あと9日".
// t is the translate function.
export function formatDueLabel(t, info, dueTime) {
    if (!info) {
        return '';
    }
    switch (info.band) {
    case 'expired':
        return info.overdueDays > 0 ? t('todo.due.over_days', {n: info.overdueDays}) : t('todo.due.over_today', {time: dueTime});
    case 'today':
        return dueTime ? t('todo.due.today_at', {time: dueTime}) : t('todo.due.today');
    case 'tomorrow':
        return dueTime ? t('todo.due.tomorrow_at', {time: dueTime}) : t('todo.due.tomorrow');
    case 'day_after':
        return dueTime ? t('todo.due.day_after_at', {time: dueTime}) : t('todo.due.day_after');
    default:
        return t('todo.due.in_days', {n: info.days});
    }
}

// getElapsedDays returns the number of calendar days since a timestamp (0 for today or the
// future).
export function getElapsedDays(timestamp, now = new Date()) {
    if (!timestamp) {
        return 0;
    }
    return Math.max(0, calendarDays(new Date(timestamp), now));
}

// formatAge returns how long ago a task was added: "今日", "昨日" or "3日前".
export function formatAge(t, timestamp, now = new Date()) {
    const days = getElapsedDays(timestamp, now);
    if (days === 0) {
        return t('todo.age.today');
    }
    if (days === 1) {
        return t('todo.age.yesterday');
    }
    return t('todo.age.days_ago', {n: days});
}

function pad(value) {
    return String(value).padStart(2, '0');
}

function weekdayLabel(locale, weekday) {
    return locale === 'ja' ? WEEKDAYS_JA[weekday] : WEEKDAYS_EN[weekday];
}

// formatDateCompact renders a date with its weekday: "2026/12/18(金)" or "2026/12/18 (Fri)".
function formatDateCompact(locale, year, month, day, weekday) {
    const label = weekdayLabel(locale, weekday);
    const date = `${year}/${pad(month)}/${pad(day)}`;
    return locale === 'ja' ? `${date}(${label})` : `${date} (${label})`;
}

// formatDateTimeCompact renders a timestamp as "2026/12/18(金) 09:42" ("2026/12/18 (Fri) 09:42"
// in English).
export function formatDateTimeCompact(locale, timestamp) {
    if (!timestamp) {
        return '';
    }
    const date = new Date(timestamp);
    return `${formatDateCompact(locale, date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getDay())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// formatDueCompact renders a due date and time the same way: "2026/12/21(月) 17:00".
export function formatDueCompact(locale, dueDate, dueTime) {
    const due = parseDue(dueDate, dueTime);
    if (!due) {
        return '';
    }
    const date = formatDateCompact(locale, due.getFullYear(), due.getMonth() + 1, due.getDate(), due.getDay());
    return dueTime ? `${date} ${dueTime}` : date;
}

// formatShortDate renders a timestamp as "12/20(日)" ("Dec 20 (Sun)" in English).
export function formatShortDate(locale, timestamp) {
    if (!timestamp) {
        return '';
    }
    const date = new Date(timestamp);
    const label = weekdayLabel(locale, date.getDay());
    if (locale === 'ja') {
        return `${date.getMonth() + 1}/${date.getDate()}(${label})`;
    }
    return `${date.toLocaleString('en-US', {month: 'short'})} ${date.getDate()} (${label})`;
}
