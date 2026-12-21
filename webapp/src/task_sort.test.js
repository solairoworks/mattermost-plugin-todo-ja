import {
    ACTIVE_SORTS,
    HISTORY_SORTS,
    NOTHING_EXPANDED,
    SORT_ADDED,
    SORT_CLOSED,
    SORT_CREATED,
    SORT_DUE,
    areAllExpanded,
    expandAll,
    loadSort,
    saveSort,
    sortHistory,
    sortIssues,
    toggleAll,
    toggleExpanded,
} from './task_sort';

const issue = (id, dueDate, dueTime) => ({id, due_date: dueDate, due_time: dueTime});
const ids = (list) => list.map((item) => item.id);

describe('sortIssues', () => {
    const issues = [
        issue('none-1'),
        issue('late', '2026-12-30'),
        issue('early-time', '2026-12-25', '09:00'),
        issue('early', '2026-12-25'),
        issue('none-2', ''),
        issue('past', '2026-12-01'),
    ];

    it('puts the earliest due date first and tasks without one last', () => {
        expect(ids(sortIssues(issues, SORT_DUE))).toEqual(['past', 'early-time', 'early', 'late', 'none-1', 'none-2']);
    });

    it('keeps the server order for ties and for the added order', () => {
        expect(ids(sortIssues(issues, SORT_ADDED))).toEqual(ids(issues));
    });

    it('does not change the input and handles missing lists', () => {
        const copy = [...issues];
        sortIssues(issues, SORT_DUE);
        expect(issues).toEqual(copy);
        expect(sortIssues(null, SORT_DUE)).toEqual([]);
    });
});

describe('sortHistory', () => {
    const entries = [
        {id: 'a', closed_at: 100, create_at: 5},
        {id: 'b', closed_at: 300, create_at: 1},
        {id: 'c', closed_at: 200, create_at: 9},
    ];

    it('sorts by the closing time or the creation time, newest first', () => {
        expect(ids(sortHistory(entries, SORT_CLOSED))).toEqual(['b', 'c', 'a']);
        expect(ids(sortHistory(entries, SORT_CREATED))).toEqual(['c', 'a', 'b']);
        expect(sortHistory(null, SORT_CLOSED)).toEqual([]);
    });
});

describe('saved sort order', () => {
    beforeEach(() => window.localStorage.clear());

    it('uses the fallback when nothing is saved', () => {
        expect(loadSort('active', ACTIVE_SORTS, SORT_DUE)).toBe(SORT_DUE);
    });

    it('remembers a saved order', () => {
        saveSort('active', SORT_ADDED);
        expect(loadSort('active', ACTIVE_SORTS, SORT_DUE)).toBe(SORT_ADDED);
        expect(loadSort('history', HISTORY_SORTS, SORT_CLOSED)).toBe(SORT_CLOSED);
    });

    it('ignores a saved value that is not offered', () => {
        saveSort('active', 'bogus');
        expect(loadSort('active', ACTIVE_SORTS, SORT_DUE)).toBe(SORT_DUE);
    });
});

describe('expanded rows', () => {
    it('opens one row at a time', () => {
        let state = toggleExpanded(NOTHING_EXPANDED, 'a');
        expect(state.ids).toEqual(['a']);
        state = toggleExpanded(state, 'b');
        expect(state.ids).toEqual(['b']);
        state = toggleExpanded(state, 'b');
        expect(state.ids).toEqual([]);
    });

    it('expands everything, then opens and closes rows one by one', () => {
        const all = ['a', 'b', 'c'];
        let state = toggleAll(NOTHING_EXPANDED, all);
        expect(state).toEqual(expandAll(all));
        expect(areAllExpanded(state, all)).toBe(true);

        state = toggleExpanded(state, 'b');
        expect(state.ids).toEqual(['a', 'c']);
        expect(areAllExpanded(state, all)).toBe(false);

        state = toggleExpanded(state, 'b');
        expect(state.ids).toEqual(['a', 'c', 'b']);
        expect(areAllExpanded(state, all)).toBe(true);
    });

    it('closes everything when all rows are open', () => {
        const all = ['a', 'b'];
        expect(toggleAll(expandAll(all), all)).toEqual(NOTHING_EXPANDED);
    });

    it('expands everything when only some rows are open', () => {
        const all = ['a', 'b'];
        expect(toggleAll({all: false, ids: ['a']}, all)).toEqual(expandAll(all));
    });

    it('is never "all expanded" for an empty list', () => {
        expect(areAllExpanded(NOTHING_EXPANDED, [])).toBe(false);
    });
});
