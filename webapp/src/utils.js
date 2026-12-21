import {getCurrentUserId} from 'mattermost-redux/selectors/entities/users';
import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {getPluginServerRoute} from './selectors';

const PostUtils = window.PostUtils;

export function isKeyPressed(e, keyCode) {
    if (!e) {
        return false;
    }
    return e.keyCode === keyCode || e.which === keyCode;
}

export function generateClassName(classes) {
    if (!classes || typeof classes !== 'object') {
        return '';
    }
    return Object.entries(classes).
        filter(([, enabled]) => Boolean(enabled)).
        map(([className]) => className).
        join(' ');
}

export function getColorStyles(theme) {
    const t = theme || {};
    const baseColor = t.centerChannelColor || '#3d3c40';
    return {
        color: t.centerChannelColor,
        backgroundColor: t.centerChannelBg,
        neutral30: changeOpacity(baseColor, 0.3),
        neutral90: changeOpacity(baseColor, 0.9),
    };
}

export function getDescription(user) {
    if (!user) {
        return '';
    }
    const parts = [];
    if (user.position) {
        parts.push(user.position);
    }
    if (user.username) {
        parts.push(`@${user.username}`);
    }
    return parts.join(' - ');
}

export function getProfilePicture(user, siteURL = '') {
    if (user && user.id) {
        const lastUpdate = user.last_picture_update || 0;
        const rawBase = siteURL || (typeof window === 'undefined' ? '' : window.location.origin);
        const normalizedBase = rawBase ? rawBase.replace(/\/+$/, '') : '';
        const query = lastUpdate ? `?_=${lastUpdate}` : '';
        return `${normalizedBase}/api/v4/users/${user.id}/image${query}`;
    }
    return '';
}

export function getUserErrorMessage(error, locale = 'en') {
    const isJa = locale === 'ja';
    if (!error) {
        return isJa ? '予期しないエラーが発生しました。' : 'An unexpected error occurred.';
    }
    const raw = typeof error === 'string' ? error : (error.message || error.details || error.error || '');
    const lower = String(raw).toLowerCase();

    if (lower.includes('network') || lower.includes('fetch') || lower.includes('failed to fetch')) {
        return isJa ? '通信エラーが発生しました。ネットワーク接続を確認してください。' : 'Network error occurred. Please check your connection.';
    }
    if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('not authorized')) {
        return isJa ? '認証エラーが発生しました。再ログインしてください。' : 'Authentication error. Please log in again.';
    }
    if (lower.includes('403') || lower.includes('forbidden')) {
        return isJa ? 'この操作を実行する権限がありません。' : 'You do not have permission to perform this action.';
    }
    if (lower.includes('404') || lower.includes('not found')) {
        return isJa ? '対象のTodoまたはユーザーが見つかりませんでした。' : 'The requested Todo or user was not found.';
    }
    if (lower.includes('timeout')) {
        return isJa ? '処理がタイムアウトしました。時間をおいて再試行してください。' : 'The request timed out. Please try again.';
    }

    if (raw) {
        return isJa ? `操作に失敗しました: ${raw}` : `Operation failed: ${raw}`;
    }
    return isJa ? '操作に失敗しました。' : 'Operation failed.';
}

export function isRequestedTodo(list, issue) {
    if (list === 'in') {
        return true;
    }
    if (issue && (issue.list === 'in' || issue.list === 'out' || Boolean(issue.user))) {
        return true;
    }
    return false;
}

export function canRemove(myList, issueList) {
    if (myList === 'out') {
        return true;
    }

    if (issueList === 'out') {
        return true;
    }

    return true;
}

export function canBump(myList, issueList) {
    if (myList === 'out') {
        return true;
    }

    if (issueList === 'out') {
        return false;
    }

    return false;
}

// getDeleteConfirmMessage returns the confirmation shown before deleting a task (added in this
// fork). A received task names its requester; a sent task warns that the assignee is notified.
export function getDeleteConfirmMessage(t, {isReceivedTask, isSentTask, requesterName}) {
    if (isReceivedTask) {
        return t('todo.confirm.delete.message_received', {user: requesterName});
    }
    return t(isSentTask ? 'todo.confirm.delete.message_sent' : 'todo.confirm.delete.message');
}

export function canComplete(list) {
    return list !== 'in';
}

export function canAccept(list) {
    return list === 'in';
}

export function canAssign(list, issue) {
    if (list === 'in') {
        return false;
    }

    if (list === 'my' && issue) {
        if (issue.list === 'out' || Boolean(issue.user)) {
            return false;
        }
    }

    return true;
}

export function isSelectedItem(issue, selectedIssue) {
    return Boolean(selectedIssue && issue && selectedIssue.id === issue.id);
}

export function sortIssues(issues, list) {
    if (!issues) {
        return [];
    }

    return [...issues].sort((a, b) => {
        if (list === 'my') {
            return (a.position || 0) - (b.position || 0);
        }
        return (b.create_at || 0) - (a.create_at || 0);
    });
}

export function formatAssigneeName(user) {
    if (!user) {
        return '';
    }
    const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim();
    if (fullName) {
        return `${fullName} (@${user.username})`;
    }
    return `@${user.username}`;
}

export function getCurrentUser(state) {
    const currentUserId = getCurrentUserId(state);
    if (!currentUserId) {
        return null;
    }
    return state.entities.users.profiles[currentUserId] || null;
}

export function getTodoPluginURL(state) {
    return `${getPluginServerRoute(state)}`;
}

export function handleFormattedTextClick(e) {
    if (!e || !e.target) {
        return;
    }
    const target = e.target.closest('a');
    if (!target) {
        return;
    }
    const href = target.getAttribute('href');
    if (href && PostUtils && typeof PostUtils.isSystemMessage === 'function') {
        // Let Mattermost handle internal links
    }
}
