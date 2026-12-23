import {getConfig} from 'mattermost-redux/selectors/entities/general';

import manifest from './manifest';
import {DEFAULT_DUE_COLORS} from './task_dates';
import {DEFAULT_DUE_TIME_SHORTCUTS} from './task_meta';
import {DEFAULT_BUSINESS_CALENDAR, DUE_DATE_SHORTCUTS} from './due_shortcuts';

const {id: pluginId} = manifest;
const getPluginState = (state) => state['plugins-' + pluginId] || {};

export const isRootModalVisible = (state) => getPluginState(state).rootModalVisible;
export const isAddCardVisible = (state) => getPluginState(state).addCardVisible;
export const isAssigneeModalVisible = (state) => getPluginState(state).assigneeModalVisible;
export const subMenu = (state) => getPluginState(state).subMenu;
export const getPostID = (state) => getPluginState(state).postID;
export const getAssignees = (state) => getPluginState(state).currentAssignees;
export const getEditingTodo = (state) => getPluginState(state).editingTodo;
export const getReasonModal = (state) => getPluginState(state).reasonModal || null;
export const getTodoToast = (state) => getPluginState(state).todoToast;
export const getShowRHSAction = (state) => getPluginState(state).rhsPluginAction;
export const getRhsState = (state) => getPluginState(state).rhsState;
export const getAddCardPrefill = (state) => getPluginState(state).addCardPrefill || null;
export const getMessage = (state) => {
    const prefill = getAddCardPrefill(state);
    if (prefill) {
        return prefill.message;
    }
    const postID = getPluginState(state).postID;
    if (!postID) {
        return '';
    }
    const post = state.entities.posts.posts[postID];
    if (!post) {
        return '';
    }
    return post.message;
};
export const getMyIssues = (state) => getAllIssues(state).my;
export const getInIssues = (state) => getAllIssues(state).in;
export const getOutIssues = (state) => getAllIssues(state).out;
export const getAllIssues = (state) => getPluginState(state).allIssues;
export const getHistory = (state) => getPluginState(state).history || {retention_days: 0, entries: []};
export const getCurrentTeamRoute = (state) => {
    const basePath = getSiteURL(state);
    const teamName = state.entities.teams.teams[state.entities.teams.currentTeamId].name;

    return basePath + '/' + teamName + '/';
};

// Note: this could be moved into mattermost-redux or mattermost-webapp.
export const getSiteURL = (state) => {
    const config = getConfig(state);

    let basePath = '';
    if (config && config.SiteURL) {
        basePath = new URL(config.SiteURL).pathname;

        if (basePath && basePath[basePath.length - 1] === '/') {
            basePath = basePath.substr(0, basePath.length - 1);
        }
    }

    return basePath;
};

export const getPluginServerRoute = (state) => {
    const siteURL = getSiteURL(state);
    return siteURL + '/plugins/' + pluginId;
};

export const isRhsVisible = (state) => getPluginState(state).isRhsVisible;
export const isTeamSidebarVisible = (state) => !getPluginState(state).isTeamSidebarHidden;

const EMPTY_RANK_CONFIG = {
    ranks: [],
    rankColors: {},
    dueColors: DEFAULT_DUE_COLORS,
    dueTimeShortcuts: DEFAULT_DUE_TIME_SHORTCUTS,
    dueDateShortcuts: DUE_DATE_SHORTCUTS,
    businessCalendar: DEFAULT_BUSINESS_CALENDAR,
};
export const getRankConfig = (state) => getPluginState(state).rankConfig || EMPTY_RANK_CONFIG;
export const getEnabledRanks = (state) => getRankConfig(state).ranks;
export const getRankColors = (state) => getRankConfig(state).rankColors;
export const getDueColors = (state) => getRankConfig(state).dueColors || DEFAULT_DUE_COLORS;
export const getDueTimeShortcuts = (state) => getRankConfig(state).dueTimeShortcuts || DEFAULT_DUE_TIME_SHORTCUTS;
export const getDueDateShortcuts = (state) => getRankConfig(state).dueDateShortcuts || DUE_DATE_SHORTCUTS;
export const getBusinessCalendar = (state) => getRankConfig(state).businessCalendar || DEFAULT_BUSINESS_CALENDAR;
export const isHelpCommentRequired = (state) => Boolean(getRankConfig(state).requireHelpComment);
export const isDeclineReasonRequired = (state) => Boolean(getRankConfig(state).requireDeclineReason);
export const isHistoryEnabled = (state) => getRankConfig(state).historyEnabled !== false;
