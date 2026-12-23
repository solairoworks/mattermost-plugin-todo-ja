// Added in this fork: adding a task for several people at once, and telling the user what became of it.

import {formatUserDisplayName} from './user_display';

// MAX_BULK_ASSIGNEES is the most people a new task can be added for. Keep it equal to
// MaxBulkAssignees of the server.
export const MAX_BULK_ASSIGNEES = 30;

// getAddedToast returns the toast to show after a task was added, or null when there is nothing to
// say: one task that shows up in the list on screen.
//
// results is the answer of the server, [{username, status}], with status added, blocked or failed.
export function getAddedToast({results, assignees, currentUsername, currentList, teammateNameDisplay, t}) {
    const list = results || [];
    const added = list.filter((result) => result.status === 'added');
    const blocked = list.filter((result) => result.status === 'blocked');
    const failed = list.filter((result) => result.status === 'failed');

    const nameOf = (result) => {
        const user = assignees.find((assignee) => assignee.username === result.username);
        const name = formatUserDisplayName(user, teammateNameDisplay, result.username);
        return t('todo.post.person', {name});
    };
    const names = (some) => some.map(nameOf).join(t('todo.common.list_separator'));

    if (blocked.length > 0 || failed.length > 0) {
        const sentences = [];
        if (list.length > 1) {
            sentences.push(t('todo.toast.bulk_partial', {total: list.length, added: added.length}));
        }
        if (blocked.length > 0) {
            sentences.push(t('todo.toast.blocked', {names: names(blocked)}));
        }
        if (failed.length > 0) {
            sentences.push(t('todo.toast.failed', {names: names(failed)}));
        }

        // It stays until it is closed: the user has to know whom to ask again.
        return {icon: 'alert-circle-outline', message: sentences.join(t('todo.common.sentence_separator')), persist: true};
    }

    if (assignees.length > 1) {
        return {icon: 'check', message: t('todo.toast.added_count', {count: assignees.length})};
    }

    // A task for someone else is added to the sent tasks and any other task to the user's own tasks.
    const target = assignees.length === 1 ? assignees[0].username : '';
    const toSent = Boolean(target) && target !== currentUsername;
    if ((toSent ? 'out' : 'my') === currentList) {
        return null;
    }
    return {icon: 'check', message: t(toSent ? 'todo.toast.added_to_sent' : 'todo.toast.added_to_my')};
}
