import {
    computeDueDateShortcuts,
    DEFAULT_BUSINESS_CALENDAR,
    DUE_DATE_SHORTCUTS,
    formatShortcutDate,
    isShortcutAvailable,
    normalizeBusinessCalendar,
    normalizeDueDateShortcuts,
    splitDueDateShortcuts,
} from './due_shortcuts';

// 2026-12-22 is a Tuesday.
const NOW = new Date(2026, 11, 22, 2, 14);

describe('computeDueDateShortcuts', () => {
    test('with Saturday and Sunday closed and no holidays', () => {
        expect(computeDueDateShortcuts(NOW, DEFAULT_BUSINESS_CALENDAR)).toEqual({
            today: '2026-12-22',
            tomorrow: '2026-12-23',
            this_week_end: '2026-12-25',
            next_week: '2026-12-29',
            next_week_end: '2027-01-01',
            week_after_next: '2027-01-05',
            this_month_business: '2026-12-31',
            this_month_end: '2026-12-31',
            next_month_business: '2027-01-29',
            next_month_end: '2027-01-31',
            this_year_business: '2026-12-31',
            this_year_end: '2026-12-31',
            fiscal_year_business: '2027-03-31',
            fiscal_year_end: '2027-03-31',
        });
    });

    test('holidays move the business days back', () => {
        const calendar = {
            closedWeekdays: [0, 6],
            weekEnd: 'last_business_day',
            holidays: ['2026-12-25', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-03-31'],
        };
        const dates = computeDueDateShortcuts(NOW, calendar);
        expect(dates.this_week_end).toBe('2026-12-24');
        expect(dates.next_week_end).toBe('2026-12-28');
        expect(dates.this_month_business).toBe('2026-12-28');
        expect(dates.this_year_business).toBe('2026-12-28');
        expect(dates.fiscal_year_business).toBe('2027-03-30');

        // Calendar dates are not moved.
        expect(dates.next_week).toBe('2026-12-29');
        expect(dates.this_month_end).toBe('2026-12-31');
        expect(dates.fiscal_year_end).toBe('2027-03-31');
    });

    test('Saturday and Sunday week end rules ignore holidays', () => {
        const saturday = computeDueDateShortcuts(NOW, {...DEFAULT_BUSINESS_CALENDAR, weekEnd: 'saturday'});
        expect(saturday.this_week_end).toBe('2026-12-26');
        expect(saturday.next_week_end).toBe('2027-01-02');
        const sunday = computeDueDateShortcuts(NOW, {...DEFAULT_BUSINESS_CALENDAR, weekEnd: 'sunday'});
        expect(sunday.this_week_end).toBe('2026-12-27');
        expect(sunday.next_week_end).toBe('2027-01-03');
    });

    test('on a Sunday the week is the one ending today', () => {
        const dates = computeDueDateShortcuts(new Date(2026, 11, 27, 9), DEFAULT_BUSINESS_CALENDAR);
        expect(dates.this_week_end).toBe('2026-12-25');
        expect(dates.next_week_end).toBe('2027-01-01');
        expect(isShortcutAvailable(dates.this_week_end, new Date(2026, 11, 27, 9))).toBe(false);
    });

    test('the fiscal year ends on the coming March 31', () => {
        expect(computeDueDateShortcuts(new Date(2027, 2, 31, 9)).fiscal_year_end).toBe('2027-03-31');
        expect(computeDueDateShortcuts(new Date(2027, 3, 1, 9)).fiscal_year_end).toBe('2028-03-31');
    });

    test('a week without business days has no week end', () => {
        const dates = computeDueDateShortcuts(NOW, {closedWeekdays: [0, 1, 2, 3, 4, 5, 6], weekEnd: 'last_business_day', holidays: []});
        expect(dates.this_week_end).toBe('');
        expect(dates.this_month_business).toBe('');
        expect(isShortcutAvailable(dates.this_week_end, NOW)).toBe(false);
    });
});

describe('settings sent by the server', () => {
    test('normalizeDueDateShortcuts', () => {
        expect(normalizeDueDateShortcuts(null)).toEqual(DUE_DATE_SHORTCUTS);
        expect(normalizeDueDateShortcuts(['tomorrow', 'x', 'today'])).toEqual(['today', 'tomorrow']);
        expect(normalizeDueDateShortcuts([])).toEqual([]);
    });

    test('normalizeBusinessCalendar', () => {
        expect(normalizeBusinessCalendar(null)).toEqual(DEFAULT_BUSINESS_CALENDAR);
        expect(normalizeBusinessCalendar({closed_weekdays: [6, 9], week_end: 'sunday', holidays: ['2027-01-01', 'bad']})).toEqual({
            closedWeekdays: [6],
            weekEnd: 'sunday',
            holidays: ['2027-01-01'],
        });
        expect(normalizeBusinessCalendar({week_end: 'friday'}).weekEnd).toBe('last_business_day');
    });

    test('isShortcutAvailable', () => {
        expect(isShortcutAvailable('2026-12-22', NOW)).toBe(true);
        expect(isShortcutAvailable('2026-12-21', NOW)).toBe(false);
        expect(isShortcutAvailable('', NOW)).toBe(false);
    });
});

test('formatShortcutDate', () => {
    expect(formatShortcutDate('ja', '2026-12-25', NOW)).toBe('12/25(金)');
    expect(formatShortcutDate('ja', '2027-03-31', NOW)).toBe('2027/3/31(水)');
    expect(formatShortcutDate('en', '2026-12-25', NOW)).toBe('Dec 25 (Fri)');
    expect(formatShortcutDate('en', '2027-03-31', NOW)).toBe('Mar 31, 2027 (Wed)');
    expect(formatShortcutDate('ja', '', NOW)).toBe('');
});

test('splitDueDateShortcuts keeps the buttons up to next weekend in front', () => {
    expect(splitDueDateShortcuts(DUE_DATE_SHORTCUTS)).toEqual({
        shown: ['today', 'tomorrow', 'this_week_end', 'next_week', 'next_week_end'],
        more: DUE_DATE_SHORTCUTS.slice(5),
    });
    expect(splitDueDateShortcuts(['today', 'this_month_end'])).toEqual({shown: ['today'], more: ['this_month_end']});
    expect(splitDueDateShortcuts(['today'])).toEqual({shown: ['today'], more: []});
});
