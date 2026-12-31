// Added in this fork: how many open tasks the people offered as assignees have.

import {DUE_BANDS} from './task_dates';
import {ALL_RANKS} from './task_meta';

// MAX_TASK_COUNT_USERS is how many people one request can ask about. Keep it equal to
// MaxTaskCountUsers of the server.
export const MAX_TASK_COUNT_USERS = 100;

// createTaskCountLoader returns a function that takes users and asks for the numbers of those not
// asked for yet. fetchCounts(userIDs) resolves to {userID: {total, pending, ranks, due}}, which is passed to
// onCounts. People whose request failed are asked for again the next time they are offered.
export function createTaskCountLoader(fetchCounts, onCounts) {
    const asked = new Set();

    const loadPart = async (ids) => {
        try {
            onCounts(await fetchCounts(ids));
        } catch (error) {
            ids.forEach((id) => asked.delete(id));
        }
    };

    return async (users) => {
        const ids = [...new Set((users || []).map((user) => user.id))].filter((id) => id && !asked.has(id));
        ids.forEach((id) => asked.add(id));

        const requests = [];
        for (let i = 0; i < ids.length; i += MAX_TASK_COUNT_USERS) {
            const part = ids.slice(i, i + MAX_TASK_COUNT_USERS);
            requests.push(loadPart(part));
        }
        await Promise.all(requests);
    };
}

// formatTaskCount returns e.g. "3件" or "3件（未承認1件含む）", and '' when the number is not known.
export function formatTaskCount(t, count) {
    if (!count) {
        return '';
    }
    if (count.pending > 0) {
        return t('todo.task_count.total_pending', {count: count.total, pending: count.pending});
    }
    return t('todo.task_count.total', {count: count.total});
}

const listCounts = (keys, counts = {}) => keys.
    filter((key) => counts[key] > 0).
    map((key) => ({key, count: counts[key]}));

// listRankCounts returns [{key, count}] of the ranks that occur, from the highest; the key of the
// tasks without a rank is ''.
export function listRankCounts(count) {
    return listCounts([...ALL_RANKS, ''], count.ranks);
}

// listDueCounts returns [{key, count}] of the due date bands that occur, from the most urgent; the
// key of the tasks without a due date is 'none'. With urgentOnly it stops at the tasks due today.
export function listDueCounts(count, urgentOnly) {
    return listCounts(urgentOnly ? ['expired', 'today'] : [...DUE_BANDS, 'none'], count.due);
}
