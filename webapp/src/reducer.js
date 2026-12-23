import {combineReducers} from 'redux';

import {DEFAULT_DUE_COLORS} from './task_dates';

import {
    GET_ASSIGNEE,
    REMOVE_ASSIGNEE,
    OPEN_ASSIGNEE_MODAL,
    CLOSE_ASSIGNEE_MODAL,
    OPEN_TODO_TOAST,
    CLOSE_TODO_TOAST,
    OPEN_ADD_CARD,
    CLOSE_ADD_CARD,
    SET_EDITING_TODO,
    REMOVE_EDITING_TODO,
    GET_ALL_ISSUES,
    GET_HISTORY,
    REMOVE_LISTED_ISSUE,
    OPEN_REASON_MODAL,
    CLOSE_REASON_MODAL,
    RECEIVED_SHOW_RHS_ACTION,
    UPDATE_RHS_STATE,
    SET_RHS_VISIBLE,
    SET_HIDE_TEAM_SIDEBAR_BUTTONS,
    SET_RANK_CONFIG,
} from './action_types';

const addCardVisible = (state = false, action) => {
    switch (action.type) {
    case OPEN_ADD_CARD:
        return true;
    case CLOSE_ADD_CARD:
        return false;
    default:
        return state;
    }
};

const assigneeModalVisible = (state = false, action) => {
    switch (action.type) {
    case OPEN_ASSIGNEE_MODAL:
        return true;
    case CLOSE_ASSIGNEE_MODAL:
        return false;
    default:
        return state;
    }
};

// The help request or decline whose comment or reason is being typed.
const reasonModal = (state = null, action) => {
    switch (action.type) {
    case OPEN_REASON_MODAL:
        return action.request;
    case CLOSE_REASON_MODAL:
        return null;
    default:
        return state;
    }
};

const todoToast = (state = null, action) => {
    switch (action.type) {
    case OPEN_TODO_TOAST:
        return action.message;
    case CLOSE_TODO_TOAST:
        return null;
    default:
        return state;
    }
};

const editingTodo = (state = null, action) => {
    switch (action.type) {
    case SET_EDITING_TODO:
        return action.issueID;
    case REMOVE_EDITING_TODO:
        return null;
    default:
        return state;
    }
};

// The people chosen for the new task. Several can be chosen: each gets a task of their own.
const NO_ASSIGNEES = [];

const currentAssignees = (state = NO_ASSIGNEES, action) => {
    switch (action.type) {
    case GET_ASSIGNEE:
        return action.assignees;
    case REMOVE_ASSIGNEE:
        return NO_ASSIGNEES;
    default:
        return state;
    }
};

const addCardPrefill = (state = null, action) => {
    switch (action.type) {
    case OPEN_ADD_CARD:
        return action.prefill || null;
    case CLOSE_ADD_CARD:
        return null;
    default:
        return state;
    }
};

const postID = (state = '', action) => {
    switch (action.type) {
    case OPEN_ADD_CARD:
        return action.postID;
    case CLOSE_ADD_CARD:
        return '';
    default:
        return state;
    }
};

const allIssues = (state = {my: [], in: [], out: []}, action) => {
    switch (action.type) {
    case GET_ALL_ISSUES:
        return action.data ?? state;
    case REMOVE_LISTED_ISSUE: {
        // Added in this fork: a task being completed or deleted leaves every list at once.
        const without = (issues) => (issues || []).filter((issue) => issue.id !== action.id);
        return {...state, my: without(state.my), in: without(state.in), out: without(state.out)};
    }
    default:
        return state;
    }
};

const history = (state = {retention_days: 0, entries: []}, action) => {
    switch (action.type) {
    case GET_HISTORY:
        if (!action.data) {
            return state;
        }
        return {
            retention_days: action.data.retention_days || 0,
            entries: action.data.entries || [],
        };
    default:
        return state;
    }
};

function rhsPluginAction(state = null, action) {
    switch (action.type) {
    case RECEIVED_SHOW_RHS_ACTION:
        return action.showRHSPluginAction;
    default:
        return state;
    }
}

function rhsState(state = '', action) {
    switch (action.type) {
    case UPDATE_RHS_STATE:
        return action.state;
    default:
        return state;
    }
}

function isRhsVisible(state = false, action) {
    switch (action.type) {
    case SET_RHS_VISIBLE:
        return action.payload;
    default:
        return state;
    }
}

function isTeamSidebarHidden(state = false, action) {
    switch (action.type) {
    case SET_HIDE_TEAM_SIDEBAR_BUTTONS:
        return action.payload;
    default:
        return state;
    }
}

// ranks: the ranks an administrator enabled, as [{rank, color}]. rankColors: the colors of all
// ranks that have one, including ranks that are no longer enabled. dueColors: the colors of the
// due date labels by band.
function rankConfig(state = {ranks: [], rankColors: {}, dueColors: DEFAULT_DUE_COLORS}, action) {
    switch (action.type) {
    case SET_RANK_CONFIG:
        return {
            ranks: action.ranks,
            rankColors: action.rankColors,
            dueColors: action.dueColors,
            dueTimeShortcuts: action.dueTimeShortcuts,
            dueDateShortcuts: action.dueDateShortcuts,
            businessCalendar: action.businessCalendar,
            requireHelpComment: action.requireHelpComment,
            requireDeclineReason: action.requireDeclineReason,
            historyEnabled: action.historyEnabled,
        };
    default:
        return state;
    }
}

export default combineReducers({
    currentAssignees,
    addCardVisible,
    addCardPrefill,
    assigneeModalVisible,
    reasonModal,
    todoToast,
    editingTodo,
    postID,
    allIssues,
    history,
    rhsState,
    rhsPluginAction,
    isRhsVisible,
    isTeamSidebarHidden,
    rankConfig,
});
