import {Client4} from 'mattermost-redux/client';
import * as TeamSelector from 'mattermost-redux/selectors/entities/teams';
import * as UserActions from 'mattermost-redux/actions/users';
import {getCurrentUser} from 'mattermost-redux/selectors/entities/users';

import {
    CLOSE_ROOT_MODAL,
    OPEN_ASSIGNEE_MODAL,
    CLOSE_ASSIGNEE_MODAL,
    OPEN_TODO_TOAST,
    CLOSE_TODO_TOAST,
    RECEIVED_SHOW_RHS_ACTION,
    UPDATE_RHS_STATE,
    SET_RHS_VISIBLE,
    SET_HIDE_TEAM_SIDEBAR_BUTTONS,
    SET_RANK_CONFIG,
    GET_ASSIGNEE,
    REMOVE_ASSIGNEE,
    OPEN_ADD_CARD,
    CLOSE_ADD_CARD,
    SET_EDITING_TODO,
    REMOVE_EDITING_TODO,
    GET_ALL_ISSUES,
    GET_HISTORY,
    REMOVE_LISTED_ISSUE,
    OPEN_REASON_MODAL,
    CLOSE_REASON_MODAL,
} from './action_types';

import {getAllIssues, getPluginServerRoute, getShowRHSAction, getTodoToast, isRhsVisible} from './selectors';
import {createConfigLoader, readConfig} from './config_loader';
import {t} from './i18n';
import {isSelfQuery, pinUserFirst} from './user_display';
import {otherPublicTeams} from './teams';
import {resolveDueColors} from './task_dates';
import {normalizeDueTimeShortcuts} from './task_meta';
import {normalizeBusinessCalendar, normalizeDueDateShortcuts} from './due_shortcuts';

const TEAMS_PAGE_SIZE = 200;
const TEAM_SEARCH_DELAY = 200;

// showRequestError tells the user that a request to the server failed (added in this fork).
const showRequestError = (dispatch, key) => {
    dispatch({
        type: OPEN_TODO_TOAST,
        message: {icon: 'alert-circle-outline', message: t(key), important: true},
    });
};

// postToServer sends a request to the plugin server and shows an error toast when it fails.
// It resolves to {data: true, response} on success and {error} on failure.
const postToServer = async (dispatch, getState, path, method, body, errorKey, options = {}) => {
    let resp;
    try {
        resp = await fetch(getPluginServerRoute(getState()) + path, Client4.getOptions({
            ...options,
            method,
            body: JSON.stringify(body),
        }));
        if (!resp.ok) {
            throw new Error(`Request to ${path} failed: ${resp.status}`);
        }
    } catch (error) {
        showRequestError(dispatch, errorKey);
        return {error};
    }
    return {data: true, response: resp};
};

// prefill (added in this fork) fills the new task form: {message, description, postPermalink, meta}.
export const openAddCard = (postID, prefill = null) => (dispatch) => {
    dispatch({
        type: OPEN_ADD_CARD,
        postID,
        prefill,
    });

    // The form shows the rank field once the settings are there.
    dispatch(ensureConfig());
};

// Records which button of a declined card was pressed, so the buttons stay hidden (added in this fork).
export const cardFollowUp = (postID, action) => async (dispatch, getState) => {
    const resp = await fetch(getPluginServerRoute(getState()) + '/card_followup', Client4.getOptions({
        method: 'post',
        body: JSON.stringify({post_id: postID, action}),
    }));
    if (!resp.ok) {
        showRequestError(dispatch, 'todo.error.card_followup');
        throw new Error(`Failed to answer the card: ${resp.status}`);
    }
};

// Opens the new task form filled with a declined task and asks who to give it to (added in this fork).
export const startReassign = (prefill) => (dispatch, getState) => {
    dispatch(removeAssignee());
    dispatch(openAddCard('', prefill));
    const showRHS = getShowRHSAction(getState());
    if (showRHS) {
        showRHS();
    }
    dispatch(openAssigneeModal());
};

export const closeAddCard = () => (dispatch) => {
    dispatch({
        type: CLOSE_ADD_CARD,
    });
};

// isKeptToast (added in this fork) tells whether a toast must not be missed: a failure, or one that
// stays until it is closed. It is shown on the next opening when the sidebar is closed.
const isKeptToast = (toast) => Boolean(toast && (toast.important || toast.persist));

export const openTodoToast = (message) => (dispatch, getState) => {
    // The sidebar was closed before the action ended: telling it on the next opening is too late.
    if (!isRhsVisible(getState()) && !isKeptToast(message)) {
        return;
    }
    dispatch({
        type: OPEN_TODO_TOAST,
        message,
    });
};

export const closeTodoToast = () => (dispatch) => {
    dispatch({
        type: CLOSE_TODO_TOAST,
    });
};

// leaveTodoToast (added in this fork) forgets the toast on screen when the sidebar is closed.
export const leaveTodoToast = () => (dispatch, getState) => {
    if (!isKeptToast(getTodoToast(getState()))) {
        dispatch(closeTodoToast());
    }
};

export const setAssignees = (assignees) => (dispatch) => {
    dispatch({
        type: GET_ASSIGNEE,
        assignees,
    });
};

export const removeAssignee = () => (dispatch) => {
    dispatch({
        type: REMOVE_ASSIGNEE,
    });
};

export const setEditingTodo = (issueID) => (dispatch) => {
    dispatch({
        type: SET_EDITING_TODO,
        issueID,
    });
};

export const removeEditingTodo = () => (dispatch) => {
    dispatch({
        type: REMOVE_EDITING_TODO,
    });
};

export const openAssigneeModal = () => (dispatch) => {
    dispatch({
        type: OPEN_ASSIGNEE_MODAL,
    });
};

export const closeAssigneeModal = () => (dispatch) => {
    dispatch({
        type: CLOSE_ASSIGNEE_MODAL,
    });
};

// Added in this fork: asks for the comment of a help request, or the reason for declining.
// request is {kind, issueId, userName}.
export const openReasonModal = (request) => ({type: OPEN_REASON_MODAL, request});

export const closeReasonModal = () => ({type: CLOSE_REASON_MODAL});

export function closeRootModal() {
    return {
        type: CLOSE_ROOT_MODAL,
    };
}

/**
 * Stores`showRHSPlugin` action returned by
 * registerRightHandSidebarComponent in plugin initialization.
 */
export function setShowRHSAction(showRHSPluginAction) {
    return {
        type: RECEIVED_SHOW_RHS_ACTION,
        showRHSPluginAction,
    };
}

export function setRhsVisible(payload) {
    return {
        type: SET_RHS_VISIBLE,
        payload,
    };
}

export function updateRhsState(rhsState) {
    return {
        type: UPDATE_RHS_STATE,
        state: rhsState,
    };
}

export const telemetry = (event, properties) => async (dispatch, getState) => {
    await fetch(getPluginServerRoute(getState()) + '/telemetry', Client4.getOptions({
        method: 'post',
        body: JSON.stringify({event, properties}),
    }));
};

// meta is the optional {dueDate, dueTime, rank} of the task. usernames are the assignees: each one
// gets a task of their own, and none means the user's own task. On success it resolves to
// {data: true, results}, where results tells for each assignee whether the task was added.
export const add = (message, postPermalink, description, usernames, postID, meta = {}) => async (dispatch, getState) => {
    const result = await postToServer(dispatch, getState, '/add', 'post', {
        send_to: usernames.length === 1 ? usernames[0] : '',
        send_to_list: usernames.length > 1 ? usernames : [],
        message,
        postPermalink,
        description,
        post_id: postID,
        due_date: meta.dueDate || '',
        due_time: meta.dueTime || '',
        rank: meta.rank || '',
    }, 'todo.error.add');
    if (result.error) {
        return result;
    }

    let results = [];
    try {
        ({results = []} = await result.response.json());
    } catch (error) {
        // The task was added; only the details of the answer are missing.
    }
    return {data: true, results};
};

// meta is the {dueDate, dueTime, rank} of the task after the edit.
export const editIssue = (postID, message, description, meta) => async (dispatch, getState) => {
    const body = {id: postID, message, description};
    if (meta) {
        body.due_date = meta.dueDate || '';
        body.due_time = meta.dueTime || '';
        body.rank = meta.rank || '';
    }
    return postToServer(dispatch, getState, '/edit', 'put', body, 'todo.error.edit');
};

export const changeAssignee = (id, assignee) => async (dispatch, getState) => {
    return postToServer(dispatch, getState, '/change_assignment', 'post', {id, send_to: assignee}, 'todo.error.assign');
};

export const fetchAllIssueLists = (reminder = false) => async (dispatch, getState) => {
    let data;
    try {
        const resp = await fetch(getPluginServerRoute(getState()) + '/lists?reminder=' + reminder, Client4.getOptions({
            method: 'get',
        }));
        data = await resp.json();
    } catch (error) {
        return {error};
    }

    dispatch({
        type: GET_ALL_ISSUES,
        data,
    });

    return {data};
};

export const fetchHistory = () => async (dispatch, getState) => {
    let data;
    try {
        const resp = await fetch(getPluginServerRoute(getState()) + '/history', Client4.getOptions({
            method: 'get',
        }));
        if (!resp.ok) {
            throw new Error(`Failed to fetch history: ${resp.status}`);
        }
        data = await resp.json();
    } catch (error) {
        return {error};
    }

    dispatch({
        type: GET_HISTORY,
        data,
    });

    return {data};
};

export const remove = (id, postId = '') => async (dispatch, getState) => {
    const body = postId ? {id, post_id: postId} : {id};
    const resp = await fetch(getPluginServerRoute(getState()) + '/remove', Client4.getOptions({
        method: 'post',
        body: JSON.stringify(body),
        keepalive: true,
    }));
    if (!resp.ok) {
        showRequestError(dispatch, 'todo.error.remove');
        throw new Error(`Failed to remove issue: ${resp.status}`);
    }
    await dispatch(fetchAllIssueLists());
};

export const decline = (id, postId = '', reason = '') => async (dispatch, getState) => {
    const body = postId ? {id, post_id: postId, reason} : {id, reason};
    const resp = await fetch(getPluginServerRoute(getState()) + '/decline', Client4.getOptions({
        method: 'post',
        body: JSON.stringify(body),
    }));
    if (!resp.ok) {
        showRequestError(dispatch, 'todo.error.decline');
        throw new Error(`Failed to decline issue: ${resp.status}`);
    }
    await dispatch(fetchAllIssueLists());
};

export const complete = (id) => async (dispatch, getState) => {
    return postToServer(dispatch, getState, '/complete', 'post', {id}, 'todo.error.complete', {keepalive: true});
};

// closeIssue (added in this fork) sends a completion or deletion whose time to undo is over. send
// is complete or remove, and undo is the toast button of this action.
export const closeIssue = (id, send, undo) => async (dispatch, getState) => {
    // The "undo" of the toast can no longer do anything.
    const toast = getTodoToast(getState());
    if (toast && toast.undo === undo) {
        dispatch(closeTodoToast());
    }

    // Nothing is left to do when the task was closed somewhere else in the meantime.
    const lists = getAllIssues(getState()) || {};
    const listed = [lists.my, lists.in, lists.out].some((issues) => (issues || []).some((issue) => issue.id === id));
    if (!listed) {
        return;
    }

    // The task leaves the lists at once, so it does not show up again in another view meanwhile.
    dispatch({type: REMOVE_LISTED_ISSUE, id});
    try {
        await send(id);
    } catch (error) {
        // The action has already shown the error; the reload below brings the task back.
    }
    await Promise.all([dispatch(fetchAllIssueLists()), dispatch(fetchHistory())]);
};

// reopenIssue (added in this fork) puts a completed or deleted task back into the lists.
export const reopenIssue = (id) => async (dispatch, getState) => {
    const result = await postToServer(dispatch, getState, '/reopen', 'post', {id}, 'todo.error.reopen');
    await Promise.all([dispatch(fetchAllIssueLists()), dispatch(fetchHistory())]);
    if (!result.error) {
        dispatch(openTodoToast({icon: 'check', message: t('todo.toast.reopened')}));
    }
    return result;
};

export const accept = (id, postId = '') => async (dispatch, getState) => {
    const body = postId ? {id, post_id: postId} : {id};
    const resp = await fetch(getPluginServerRoute(getState()) + '/accept', Client4.getOptions({
        method: 'post',
        body: JSON.stringify(body),
    }));
    if (!resp.ok) {
        showRequestError(dispatch, 'todo.error.accept');
        throw new Error(`Failed to accept issue: ${resp.status}`);
    }
    await dispatch(fetchAllIssueLists());
};

export const bump = (id) => async (dispatch, getState) => {
    return postToServer(dispatch, getState, '/bump', 'post', {id}, 'todo.error.bump');
};

export const requestHelp = (id, comment = '') => async (dispatch, getState) => {
    const resp = await fetch(getPluginServerRoute(getState()) + '/help', Client4.getOptions({
        method: 'post',
        body: JSON.stringify({id, comment}),
    }));
    if (!resp.ok) {
        showRequestError(dispatch, 'todo.error.help');
        throw new Error(`Failed to request help: ${resp.status}`);
    }
};

let latestTeamSearch = 0;

// searchOtherTeamUsers finds the members of a team the user has not joined. Mattermost does not let
// the user search them, so the plugin server does. It waits for a pause in typing, and returns
// nothing when a newer search has started (the selector ignores the result of an old search).
const searchOtherTeamUsers = (term, teamId) => async (dispatch, getState) => {
    latestTeamSearch++;
    const search = latestTeamSearch;
    if (term) {
        await new Promise((resolve) => setTimeout(resolve, TEAM_SEARCH_DELAY));
        if (search !== latestTeamSearch) {
            return [];
        }
    }

    const query = new URLSearchParams({team_id: teamId, term: term || ''});
    try {
        const resp = await fetch(`${getPluginServerRoute(getState())}/team_users?${query}`, Client4.getOptions({method: 'get'}));
        if (!resp.ok) {
            throw new Error(`Failed to search team users: ${resp.status}`);
        }
        return await resp.json();
    } catch (error) {
        showRequestError(dispatch, 'todo.error.team_users');
        throw error;
    }
};

// fetchOtherPublicTeams (added in this fork) returns the public teams that the user has not joined.
export const fetchOtherPublicTeams = () => async (dispatch, getState) => {
    const teams = [];
    let total = 1;
    for (let page = 0; page * TEAMS_PAGE_SIZE < total; page++) {
        const result = await Client4.getTeams(page, TEAMS_PAGE_SIZE, true); // eslint-disable-line no-await-in-loop
        teams.push(...result.teams);
        total = result.total_count;
    }
    return otherPublicTeams(teams, TeamSelector.getMyTeams(getState()));
};

export function autocompleteUsers(username) {
    return (doDispatch, getState) => doDispatch(autocompleteTeamUsers(username, TeamSelector.getCurrentTeam(getState()).id));
}

// autocompleteTeamUsers (added in this fork) finds the members of any team the user can see.
export function autocompleteTeamUsers(username, teamId) {
    return async (doDispatch, getState) => {
        const currentUser = getCurrentUser(getState());

        // "@me" always means the current user, without searching the server.
        if (isSelfQuery(username)) {
            return currentUser ? [currentUser] : [];
        }

        let users;
        if (TeamSelector.getTeamMemberships(getState())[teamId]) {
            const {data} = await doDispatch(UserActions.autocompleteUsers(username, teamId));
            users = data.users.filter((user) => user.delete_at === 0);
        } else {
            users = await doDispatch(searchOtherTeamUsers(username, teamId));
        }

        // Keep the current user at the top. With an empty input, show them even
        // if the server did not return them.
        const isEmptyInput = !username || !username.trim();
        return pinUserFirst(users, currentUser, isEmptyInput);
    };
}

// fetchTaskCounts (added in this fork) asks how many open tasks each user has and resolves to
// {userID: {total, pending, ranks, due}}. It throws when the request fails: the numbers are only a
// hint, so no error is shown.
export const fetchTaskCounts = (userIDs) => async (dispatch, getState) => {
    const resp = await fetch(getPluginServerRoute(getState()) + '/task_counts', Client4.getOptions({
        method: 'post',
        body: JSON.stringify({user_ids: userIDs}),
    }));
    if (!resp.ok) {
        throw new Error(`Failed to get the task counts: ${resp.status}`);
    }
    const {counts} = await resp.json();
    return counts || {};
};

export function setHideTeamSidebar(payload) {
    return {
        type: SET_HIDE_TEAM_SIDEBAR_BUTTONS,
        payload,
    };
}

export function setRankConfig(data) {
    return {
        type: SET_RANK_CONFIG,
        ranks: data && Array.isArray(data.ranks) ? data.ranks : [],
        rankColors: data && data.rank_colors && typeof data.rank_colors === 'object' ? data.rank_colors : {},
        dueColors: resolveDueColors(data && data.due_colors),
        dueTimeShortcuts: normalizeDueTimeShortcuts(data && data.due_time_shortcuts),
        dueDateShortcuts: normalizeDueDateShortcuts(data && data.due_date_shortcuts),
        businessCalendar: normalizeBusinessCalendar(data && data.business_calendar),
        requireHelpComment: Boolean(data && data.require_help_comment),
        requireDeclineReason: Boolean(data && data.require_decline_reason),
        historyEnabled: !data || data.history_enabled !== false,
    };
}

// Added in this fork: loads the settings with retries (see config_loader.js). It is created on first
// use because it needs the store.
let configLoader = null;
const getConfigLoader = (dispatch, getState) => {
    if (!configLoader) {
        configLoader = createConfigLoader(
            async () => readConfig(await fetch(getPluginServerRoute(getState()) + '/config', Client4.getOptions({
                method: 'get',
            }))),
            (data) => {
                dispatch(setHideTeamSidebar(data.hide_team_sidebar));
                dispatch(setRankConfig(data));
            },
        );
    }
    return configLoader;
};

// updateConfig requests the settings from the server.
export const updateConfig = () => (dispatch, getState) => getConfigLoader(dispatch, getState).load();

// ensureConfig requests them only when they could not be loaded yet.
export const ensureConfig = () => (dispatch, getState) => getConfigLoader(dispatch, getState).ensure();

// receiveConfig stores the settings the server sent after a change.
export const receiveConfig = (data) => (dispatch, getState) => getConfigLoader(dispatch, getState).receive(data);

export const stopConfigUpdate = () => (dispatch, getState) => getConfigLoader(dispatch, getState).stop();
