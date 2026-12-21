// Added in this fork: the dates of the due date shortcut buttons, counted from the viewer's
// today with the business calendar (closed weekdays and holidays) set in the System Console.

import {formatShortDate} from './task_dates';

// Every due date button, in display order. Must match dueDateShortcutKeys in
// server/due_date_shortcuts.go.
export const DUE_DATE_SHORTCUTS = [
    'today',
    'tomorrow',
    'this_week_end',
    'next_week',
    'next_week_end',
    'week_after_next',
    'this_month_business',
    'this_month_end',
    'next_month_business',
    'next_month_end',
    'this_year_business',
    'this_year_end',
    'fiscal_year_business',
    'fiscal_year_end',
];

// The date buttons up to this one are always shown; the others are shown after "More" is clicked.
export const FIRST_HIDDEN_SHORTCUT_INDEX = DUE_DATE_SHORTCUTS.indexOf('next_week_end') + 1;

// splitDueDateShortcuts splits the enabled buttons into the ones always shown and the ones behind
// the "More" button.
export function splitDueDateShortcuts(keys) {
    const shown = [];
    const more = [];
    keys.forEach((key) => {
        if (DUE_DATE_SHORTCUTS.indexOf(key) < FIRST_HIDDEN_SHORTCUT_INDEX) {
            shown.push(key);
        } else {
            more.push(key);
        }
    });
    return {shown, more};
}

export const WEEK_END_RULES = ['last_business_day', 'saturday', 'sunday'];

export const DEFAULT_BUSINESS_CALENDAR = {closedWeekdays: [0, 6], weekEnd: 'last_business_day', holidays: []};

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// normalizeDueDateShortcuts keeps the known keys of a list in display order. A value that is not
// a list shows every button.
export function normalizeDueDateShortcuts(list) {
    if (!Array.isArray(list)) {
        return [...DUE_DATE_SHORTCUTS];
    }
    return DUE_DATE_SHORTCUTS.filter((key) => list.includes(key));
}

// normalizeBusinessCalendar reads the business_calendar value sent by the server.
export function normalizeBusinessCalendar(data) {
    if (!data || typeof data !== 'object') {
        return DEFAULT_BUSINESS_CALENDAR;
    }
    const closed = Array.isArray(data.closed_weekdays) ? data.closed_weekdays : DEFAULT_BUSINESS_CALENDAR.closedWeekdays;
    return {
        closedWeekdays: [0, 1, 2, 3, 4, 5, 6].filter((weekday) => closed.includes(weekday)),
        weekEnd: WEEK_END_RULES.includes(data.week_end) ? data.week_end : 'last_business_day',
        holidays: Array.isArray(data.holidays) ? data.holidays.filter((date) => typeof date === 'string' && DATE_PATTERN.test(date)) : [],
    };
}

function pad(value) {
    return String(value).padStart(2, '0');
}

// toDateKey renders a local date as YYYY-MM-DD.
export function toDateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// day builds a local date at noon, which keeps day arithmetic away from daylight saving changes.
function day(year, month, date) {
    return new Date(year, month, date, 12);
}

function addDays(date, days) {
    return day(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function isBusinessDay(date, calendar, holidaySet) {
    return !calendar.closedWeekdays.includes(date.getDay()) && !holidaySet.has(toDateKey(date));
}

// lastBusinessDay returns the last business day from start to end (both included), or null.
function lastBusinessDay(start, end, calendar, holidaySet) {
    for (let d = end; toDateKey(d) >= toDateKey(start); d = addDays(d, -1)) {
        if (isBusinessDay(d, calendar, holidaySet)) {
            return d;
        }
    }
    return null;
}

// weekEnd returns the week end of the week (Monday to Sunday) that starts on monday.
function weekEnd(monday, calendar, holidaySet) {
    switch (calendar.weekEnd) {
    case 'saturday':
        return addDays(monday, 5);
    case 'sunday':
        return addDays(monday, 6);
    default:
        return lastBusinessDay(monday, addDays(monday, 6), calendar, holidaySet);
    }
}

// computeDueDateShortcuts returns {key: 'YYYY-MM-DD' or ''} for every button. '' means there is
// no such day (a week or a month without a business day). A date before today is returned as is;
// use isShortcutAvailable to tell whether it can still be picked.
export function computeDueDateShortcuts(now = new Date(), calendarData = DEFAULT_BUSINESS_CALENDAR) {
    const calendar = calendarData || DEFAULT_BUSINESS_CALENDAR;
    const holidaySet = new Set(calendar.holidays);
    const today = day(now.getFullYear(), now.getMonth(), now.getDate());
    const year = today.getFullYear();
    const month = today.getMonth();

    const monday = addDays(today, -((today.getDay() + 6) % 7));
    const monthEnd = day(year, month + 1, 0);
    const nextMonthEnd = day(year, month + 2, 0);
    const yearEnd = day(year, 11, 31);

    // The fiscal year runs from April 1 to March 31.
    const fiscalEndYear = month <= 2 ? year : year + 1;
    const fiscalEnd = day(fiscalEndYear, 2, 31);
    const fiscalStart = day(fiscalEndYear - 1, 3, 1);

    const last = (start, end) => lastBusinessDay(start, end, calendar, holidaySet);
    const dates = {
        today,
        tomorrow: addDays(today, 1),
        this_week_end: weekEnd(monday, calendar, holidaySet),
        next_week: addDays(today, 7),
        next_week_end: weekEnd(addDays(monday, 7), calendar, holidaySet),
        week_after_next: addDays(today, 14),
        this_month_business: last(day(year, month, 1), monthEnd),
        this_month_end: monthEnd,
        next_month_business: last(day(year, month + 1, 1), nextMonthEnd),
        next_month_end: nextMonthEnd,
        this_year_business: last(day(year, 0, 1), yearEnd),
        this_year_end: yearEnd,
        fiscal_year_business: last(fiscalStart, fiscalEnd),
        fiscal_year_end: fiscalEnd,
    };

    const result = {};
    DUE_DATE_SHORTCUTS.forEach((key) => {
        result[key] = dates[key] ? toDateKey(dates[key]) : '';
    });
    return result;
}

// isShortcutAvailable tells whether a button date can be picked: it exists and is not past.
export function isShortcutAvailable(date, now = new Date()) {
    return Boolean(date) && date >= toDateKey(now);
}

// formatShortcutDate renders the date of a button: "12/25(金)" ("Dec 25 (Fri)"), with the year
// when it is not this year: "2027/3/31(水)" ("Mar 31, 2027 (Wed)").
export function formatShortcutDate(locale, dateKey, now = new Date()) {
    const match = DATE_PATTERN.exec(dateKey || '');
    if (!match) {
        return '';
    }
    const date = day(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const short = formatShortDate(locale, date.getTime());
    if (date.getFullYear() === now.getFullYear()) {
        return short;
    }
    if (locale === 'ja') {
        return `${date.getFullYear()}/${short}`;
    }
    return short.replace(' (', `, ${date.getFullYear()} (`);
}
