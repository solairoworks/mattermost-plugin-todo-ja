import {
    DEFAULT_DUE_TIME_SHORTCUTS,
    formatDue,
    formatTaskId,
    getOldTaskMeta,
    getRankColor,
    getTaskMeta,
    hasTaskMeta,
    isPastDue,
    normalizeDueTimeShortcuts,
    parseDue,
    rankOptions,
} from './task_meta';

describe('formatTaskId', () => {
    it('shows the number of a task as its ID', () => {
        expect(formatTaskId(128)).toBe('T-128');
    });

    it('shows nothing for a task without a number', () => {
        expect(formatTaskId()).toBe('');
        expect(formatTaskId(0)).toBe('');
        expect(formatTaskId('128')).toBe('');
    });
});

describe('getTaskMeta', () => {
    test('reads snake_case keys of issues', () => {
        expect(getTaskMeta({due_date: '2026-12-25', due_time: '18:00', rank: 'S'})).toEqual({dueDate: '2026-12-25', dueTime: '18:00', rank: 'S'});
    });

    test('reads camelCase keys of card props', () => {
        expect(getTaskMeta({dueDate: '2026-12-25', rank: 'A'})).toEqual({dueDate: '2026-12-25', dueTime: '', rank: 'A'});
    });

    test('tolerates old data without the fields', () => {
        expect(getTaskMeta({})).toEqual({dueDate: '', dueTime: '', rank: ''});
        expect(getTaskMeta(null)).toEqual({dueDate: '', dueTime: '', rank: ''});
        expect(hasTaskMeta(getTaskMeta({}))).toBe(false);
    });

    test('ignores a time without a date', () => {
        expect(getTaskMeta({due_time: '18:00'}).dueTime).toBe('');
    });

    test('reads the old values of an edit card', () => {
        expect(getOldTaskMeta({oldDueDate: '2026-12-24', oldRank: 'B'})).toEqual({dueDate: '2026-12-24', dueTime: '', rank: 'B'});
    });
});

describe('isPastDue', () => {
    const now = new Date(2026, 11, 20, 15, 30);

    test('past dates are past', () => {
        expect(isPastDue('2026-12-19', '', now)).toBe(true);
        expect(isPastDue('2026-12-19', '23:59', now)).toBe(true);
    });

    test('future dates are not past', () => {
        expect(isPastDue('2026-12-21', '', now)).toBe(false);
        expect(isPastDue('2027-01-01', '00:00', now)).toBe(false);
    });

    test('today without a time is not past', () => {
        expect(isPastDue('2026-12-20', '', now)).toBe(false);
    });

    test('today with a time depends on the time', () => {
        expect(isPastDue('2026-12-20', '15:29', now)).toBe(true);
        expect(isPastDue('2026-12-20', '15:31', now)).toBe(false);
    });

    test('missing or invalid dates are not past', () => {
        expect(isPastDue('', '', now)).toBe(false);
        expect(isPastDue('2026-02-31', '', now)).toBe(false);
        expect(parseDue('abc', '')).toBeNull();
    });
});

describe('formatDue', () => {
    test('Japanese', () => {
        expect(formatDue('ja', '2026-12-05', '')).toBe('2026年12月5日(土)');
        expect(formatDue('ja', '2026-12-05', '09:30')).toBe('2026年12月5日(土) 09:30');
    });

    test('English', () => {
        expect(formatDue('en', '2026-12-05', '09:30')).toBe('Sat, December 5, 2026 09:30');
    });

    test('Sunday is (日) in Japanese', () => {
        expect(formatDue('ja', '2026-12-27', '')).toBe('2026年12月27日(日)');
        expect(formatDue('en', '2026-12-27', '')).toBe('Sun, December 27, 2026');
    });

    test('empty without a date', () => {
        expect(formatDue('ja', '', '09:30')).toBe('');
    });
});

describe('rank helpers', () => {
    test('getRankColor only returns valid colors', () => {
        expect(getRankColor({S: '#ff0000'}, 'S')).toBe('#ff0000');
        expect(getRankColor({S: 'red'}, 'S')).toBe('');
        expect(getRankColor({}, 'S')).toBe('');
        expect(getRankColor(null, 'S')).toBe('');
    });

    test('rankOptions keeps a retired current rank', () => {
        const enabled = [{rank: 'S'}, {rank: 'A'}];
        expect(rankOptions(enabled, '')).toEqual([{rank: 'S', retired: false}, {rank: 'A', retired: false}]);
        expect(rankOptions(enabled, 'A')).toEqual([{rank: 'S', retired: false}, {rank: 'A', retired: false}]);
        expect(rankOptions(enabled, 'F')).toEqual([{rank: 'S', retired: false}, {rank: 'A', retired: false}, {rank: 'F', retired: true}]);
        expect(rankOptions(null, '')).toEqual([]);
    });
});

describe('normalizeDueTimeShortcuts', () => {
    test('gives the defaults for a value that is not a list', () => {
        expect(normalizeDueTimeShortcuts(null)).toEqual(DEFAULT_DUE_TIME_SHORTCUTS);
        expect(normalizeDueTimeShortcuts('09:00')).toEqual(DEFAULT_DUE_TIME_SHORTCUTS);
    });

    test('keeps four valid slots', () => {
        expect(normalizeDueTimeShortcuts(['10:00', '', 'x', '11:00', '12:00'])).toEqual(['10:00', '', '', '11:00']);
        expect(normalizeDueTimeShortcuts([])).toEqual(['', '', '', '']);
    });
});
