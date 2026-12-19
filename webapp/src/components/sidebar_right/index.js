// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {getSiteURL, getTodoToast, getMyIssues, getInIssues, getOutIssues, getHistory} from '../../selectors';
import {remove, fetchAllIssueLists, fetchHistory, openAssigneeModal, openAddCard, closeAddCard, complete, bump, accept, decline, requestHelp, telemetry, setRhsVisible} from '../../actions';

import SidebarRight from './sidebar_right.jsx';

function mapStateToProps(state) {
    return {
        myIssues: getMyIssues(state),
        inIssues: getInIssues(state),
        outIssues: getOutIssues(state),
        history: getHistory(state),
        todoToast: getTodoToast(state),
        siteURL: getSiteURL(state),
        rhsState: state['plugins-com.mattermost.plugin-todo'].rhsState,
    };
}

function mapDispatchToProps(dispatch) {
    return {
        actions: bindActionCreators({
            remove,
            complete,
            accept,
            decline,
            bump,
            requestHelp,
            fetchAllIssueLists,
            fetchHistory,
            openAddCard,
            closeAddCard,
            openAssigneeModal,
            telemetry,
            setVisible: setRhsVisible,
        }, dispatch),
    };
}

export default connect(mapStateToProps, mapDispatchToProps)(SidebarRight);
