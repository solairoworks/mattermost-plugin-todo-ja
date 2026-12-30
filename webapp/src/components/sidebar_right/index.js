// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {getSiteURL, getTodoToast, getMyIssues, getInIssues, getOutIssues, getHistory, getRhsState} from '../../selectors';
import {remove, fetchAllIssueLists, fetchHistory, ensureConfig, openAssigneeModal, openAddCard, closeAddCard, complete, bump, accept, telemetry, setRhsVisible, closeTodoToast, leaveTodoToast} from '../../actions';

import SidebarRight from './sidebar_right.jsx';

function mapStateToProps(state) {
    return {
        myIssues: getMyIssues(state),
        inIssues: getInIssues(state),
        outIssues: getOutIssues(state),
        history: getHistory(state),
        todoToast: getTodoToast(state),
        siteURL: getSiteURL(state),
        rhsState: getRhsState(state),
    };
}

function mapDispatchToProps(dispatch) {
    return {
        actions: bindActionCreators({
            remove,
            complete,
            accept,
            bump,
            fetchAllIssueLists,
            fetchHistory,
            ensureConfig,
            openAddCard,
            closeAddCard,
            openAssigneeModal,
            telemetry,
            setVisible: setRhsVisible,
            closeTodoToast,
            leaveTodoToast,
        }, dispatch),
    };
}

export default connect(mapStateToProps, mapDispatchToProps)(SidebarRight);
