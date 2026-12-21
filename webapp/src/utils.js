import {getCurrentUserId} from 'mattermost-redux/selectors/entities/users';
import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {getPluginServerRoute} from './selectors';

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

// getInternalPath returns the path of a link inside this Mattermost site, relative to the
// site's base path, or '' for a link that leaves the site.
export function getInternalPath(href, origin, basename = '') {
    if (!href || !origin) {
        return '';
    }
    let url;
    try {
        url = new URL(href, origin);
    } catch {
        return '';
    }
    if (url.origin !== origin) {
        return '';
    }
    let path = url.pathname + url.search + url.hash;
    const base = (basename || '').replace(/\/+$/, '');
    if (base) {
        if (path === base) {
            return '/';
        }
        if (!path.startsWith(base + '/')) {
            return '';
        }
        path = path.slice(base.length);
    }
    return path;
}

// openInternalLink opens a link inside this Mattermost site in the center channel without
// reloading the page. It returns false, and leaves the click to the browser, for a link to
// another site, a click with a modifier key (new tab or window) or when Mattermost's router is
// not available.
export function openInternalLink(e, href) {
    if (!e || e.defaultPrevented || (e.button && e.button !== 0) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return false;
    }
    if (typeof window === 'undefined') {
        return false;
    }
    const history = window.WebappUtils && window.WebappUtils.browserHistory;
    if (!history || typeof history.push !== 'function') {
        return false;
    }
    const path = getInternalPath(href, window.location.origin, window.basename);
    if (!path) {
        return false;
    }
    e.preventDefault();
    history.push(path);
    return true;
}

// handleFormattedTextClick opens links to this site, such as a permalink in a task, without
// reloading the page.
export function handleFormattedTextClick(e) {
    if (!e || !e.target || typeof e.target.closest !== 'function') {
        return;
    }
    const target = e.target.closest('a');
    if (!target) {
        return;
    }
    openInternalLink(e, target.getAttribute('href'));
}
