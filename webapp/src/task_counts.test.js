// Added in this fork: tests for the number of open tasks of the people offered as assignees.

import {createTaskCountLoader, formatTaskCount, listDueCounts, listRankCounts, MAX_TASK_COUNT_USERS} from './task_counts';

const users = (...ids) => ids.map((id) => ({id}));
const answerFirst = (ids) => Promise.resolve({[ids[0]]: {total: 1, pending: 0}});
const manyUsers = Array.from({length: MAX_TASK_COUNT_USERS + 1}, (_, i) => ({id: `u${i}`}));

describe('createTaskCountLoader', () => {
    test('asks for each person once and passes the numbers on', async () => {
        const fetchCounts = jest.fn(answerFirst);
        const onCounts = jest.fn();
        const load = createTaskCountLoader(fetchCounts, onCounts);

        await load(users('a', 'b', 'a'));
        await load(users('b', 'c'));
        await load(users('a'));
        await load(undefined); // eslint-disable-line no-undefined

        expect(fetchCounts.mock.calls).toEqual([[['a', 'b']], [['c']]]);
        expect(onCounts.mock.calls).toEqual([[{a: {total: 1, pending: 0}}], [{c: {total: 1, pending: 0}}]]);
    });

    test('a failure is not reported and is asked for again', async () => {
        const fetchCounts = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({a: {total: 2, pending: 0}});
        const onCounts = jest.fn();
        const load = createTaskCountLoader(fetchCounts, onCounts);

        await load(users('a'));
        expect(onCounts).not.toHaveBeenCalled();
        await load(users('a'));
        expect(onCounts).toHaveBeenCalledWith({a: {total: 2, pending: 0}});
    });

    test('splits more people than one request can take', async () => {
        const fetchCounts = jest.fn().mockResolvedValue({});
        const load = createTaskCountLoader(fetchCounts, jest.fn());
        await load(manyUsers);
        expect(fetchCounts.mock.calls[0][0]).toHaveLength(MAX_TASK_COUNT_USERS);
        expect(fetchCounts.mock.calls[1][0]).toHaveLength(1);
    });
});

describe('formatTaskCount', () => {
    const t = (key, values) => `${key} ${JSON.stringify(values)}`;

    test('tells an unknown number from zero', () => {
        expect(formatTaskCount(t, undefined)).toBe(''); // eslint-disable-line no-undefined
        expect(formatTaskCount(t, {total: 0, pending: 0})).toBe('todo.task_count.total {"count":0}');
    });

    test('mentions the tasks waiting to be accepted', () => {
        expect(formatTaskCount(t, {total: 3, pending: 1})).toBe('todo.task_count.total_pending {"count":3,"pending":1}');
    });
});

describe('listRankCounts and listDueCounts', () => {
    const count = {total: 6, pending: 0, ranks: {'': 2, B: 1, SS: 3}, due: {none: 1, within_7_days: 2, today: 2, expired: 1}};
    const keys = (list) => list.map((item) => `${item.key}:${item.count}`);

    test('list only what occurs, the most important first', () => {
        expect(keys(listRankCounts(count))).toEqual(['SS:3', 'B:1', ':2']);
        expect(keys(listDueCounts(count))).toEqual(['expired:1', 'today:2', 'within_7_days:2', 'none:1']);
        expect(keys(listDueCounts(count, true))).toEqual(['expired:1', 'today:2']);
    });
});
