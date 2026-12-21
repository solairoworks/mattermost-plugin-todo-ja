import {calendarDays, formatAge, formatDateTimeCompact, formatDueCompact, formatDueLabel, formatShortDate, getDueBand, getElapsedDays, resolveDueColors, DEFAULT_DUE_COLORS} from './task_dates';

// Monday 2026-12-21 10:00 local time
const NOW = new Date(2026, 11, 21, 10, 0, 0);

const band = (date, time = '') => getDueBand(date, time, NOW);

describe('getDueBand', () => {
    it('returns null without a valid date', () => {
        expect(band('')).toBeNull();
        expect(band('2026-02-31')).toBeNull();
    });

    it('marks past days as expired and counts the days', () => {
        expect(band('2026-12-20')).toEqual({band: 'expired', days: -1, overdueDays: 1});
        expect(band('2026-12-19')).toEqual({band: 'expired', days: -2, overdueDays: 2});
        expect(band('2025-01-01').band).toBe('expired');
    });

    it('treats a due time that passed earlier today as expired, but not a date without a time', () => {
        expect(band('2026-12-21', '09:00')).toEqual({band: 'expired', days: 0, overdueDays: 0});
        expect(band('2026-12-21', '17:00').band).toBe('today');
        expect(band('2026-12-21').band).toBe('today');
    });

    it('picks today, tomorrow and the day after tomorrow', () => {
        expect(band('2026-12-22').band).toBe('tomorrow');
        expect(band('2026-12-23').band).toBe('day_after');
    });

    it('uses within_7_days before this_month, and this_month before the default', () => {
        expect(band('2026-12-24')).toEqual({band: 'within_7_days', days: 3, overdueDays: 0});
        expect(band('2026-12-28').band).toBe('within_7_days');
        expect(band('2026-12-29')).toEqual({band: 'this_month', days: 8, overdueDays: 0});
        expect(band('2026-12-31').band).toBe('this_month');
        expect(band('2027-01-01').band).toBe('default');
        expect(band('2027-12-25').band).toBe('default');
    });

    it('does not treat the same month of another year as this month', () => {
        expect(band('2027-12-25').band).toBe('default');
    });

    it('gives within_7_days when the 7 days cross into the next month', () => {
        const lateNow = new Date(2026, 11, 29, 10, 0, 0);
        expect(getDueBand('2027-01-03', '', lateNow).band).toBe('within_7_days');
        expect(getDueBand('2027-01-10', '', lateNow).band).toBe('default');
    });
});

describe('formatDueLabel', () => {
    const t = (key, params = {}) => `${key}${Object.keys(params).length ? JSON.stringify(params) : ''}`;

    it('names the day for the near bands, with the time when there is one', () => {
        expect(formatDueLabel(t, band('2026-12-21'), '')).toBe('todo.due.today');
        expect(formatDueLabel(t, band('2026-12-21', '17:00'), '17:00')).toBe('todo.due.today_at{"time":"17:00"}');
        expect(formatDueLabel(t, band('2026-12-22'), '')).toBe('todo.due.tomorrow');
        expect(formatDueLabel(t, band('2026-12-22', '08:30'), '08:30')).toBe('todo.due.tomorrow_at{"time":"08:30"}');
        expect(formatDueLabel(t, band('2026-12-23'), '')).toBe('todo.due.day_after');
        expect(formatDueLabel(t, band('2026-12-23', '08:30'), '08:30')).toBe('todo.due.day_after_at{"time":"08:30"}');
    });

    it('counts days for the other bands', () => {
        expect(formatDueLabel(t, band('2026-12-30'), '')).toBe('todo.due.in_days{"n":9}');
        expect(formatDueLabel(t, band('2026-12-19'), '')).toBe('todo.due.over_days{"n":2}');
        expect(formatDueLabel(t, band('2026-12-21', '09:00'), '09:00')).toBe('todo.due.over_today{"time":"09:00"}');
    });

    it('returns an empty text without a band', () => {
        expect(formatDueLabel(t, null, '')).toBe('');
    });
});

describe('days since a task was added', () => {
    const t = (key, params = {}) => `${key}${Object.keys(params).length ? JSON.stringify(params) : ''}`;

    it('counts calendar days, not 24 hour periods', () => {
        expect(calendarDays(new Date(2026, 11, 20, 23, 59), new Date(2026, 11, 21, 0, 1))).toBe(1);
        expect(calendarDays(new Date(2026, 11, 21, 0, 1), new Date(2026, 11, 21, 23, 59))).toBe(0);
    });

    it('formats today, yesterday and older', () => {
        expect(formatAge(t, new Date(2026, 11, 21, 8, 0).getTime(), NOW)).toBe('todo.age.today');
        expect(formatAge(t, new Date(2026, 11, 20, 23, 0).getTime(), NOW)).toBe('todo.age.yesterday');
        expect(formatAge(t, new Date(2026, 11, 18, 9, 42).getTime(), NOW)).toBe('todo.age.days_ago{"n":3}');
    });

    it('never goes negative', () => {
        expect(getElapsedDays(new Date(2026, 11, 25).getTime(), NOW)).toBe(0);
        expect(getElapsedDays(0, NOW)).toBe(0);
    });
});

describe('date formatting', () => {
    const stamp = new Date(2026, 11, 18, 9, 42).getTime();

    it('formats a timestamp with the weekday', () => {
        expect(formatDateTimeCompact('ja', stamp)).toBe('2026/12/18(金) 09:42');
        expect(formatDateTimeCompact('en', stamp)).toBe('2026/12/18 (Fri) 09:42');
        expect(formatDateTimeCompact('ja', 0)).toBe('');
    });

    it('formats a due date with and without a time', () => {
        expect(formatDueCompact('ja', '2026-12-21', '17:00')).toBe('2026/12/21(月) 17:00');
        expect(formatDueCompact('ja', '2026-12-30', '')).toBe('2026/12/30(水)');
        expect(formatDueCompact('en', '2026-12-30', '')).toBe('2026/12/30 (Wed)');
        expect(formatDueCompact('ja', '', '')).toBe('');
    });

    it('formats a short date', () => {
        expect(formatShortDate('ja', new Date(2026, 11, 20, 18, 2).getTime())).toBe('12/20(日)');
        expect(formatShortDate('en', new Date(2026, 11, 20, 18, 2).getTime())).toBe('Dec 20 (Sun)');
    });
});

describe('resolveDueColors', () => {
    it('gives the defaults without a setting', () => {
        expect(resolveDueColors(null)).toEqual(DEFAULT_DUE_COLORS);
        expect(resolveDueColors({})).toEqual(DEFAULT_DUE_COLORS);
    });

    it('keeps valid colors and falls back for invalid ones', () => {
        const resolved = resolveDueColors({today: {color: '#112233', background: 'red'}, expired: 'x'});
        expect(resolved.today).toEqual({color: '#112233', background: DEFAULT_DUE_COLORS.today.background});
        expect(resolved.expired).toEqual(DEFAULT_DUE_COLORS.expired);
    });
});
