// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {fetchAllIssueLists, updateRhsState, telemetry, openAddCard} from '../../actions';
import {getMyIssues, getInIssues, getOutIssues, getShowRHSAction, isRhsVisible} from '../../selectors';

import SidebarButtons from './sidebar_buttons.jsx';

function mapStateToProps(state) {
    return {
        myIssues: getMyIssues(state),
        inIssues: getInIssues(state),
        outIssues: getOutIssues(state),
        isRhsVisible: isRhsVisible(state),
        rhsState: state['plugins-com.mattermost.plugin-todo']?.rhsState,
        showRHSAction: getShowRHSAction(state),
    };
}

function mapDispatchToProps(dispatch) {
    return {
        actions: bindActionCreators({
            fetchAllIssueLists,
            updateRhsState,
            telemetry,
            openAddCard,
        }, dispatch),
    };
}

function mergeProps(stateProps, dispatchProps, ownProps) {
    const {showRHSAction, ...restStateProps} = stateProps;
    return {
        ...ownProps,
        ...restStateProps,
        actions: {
            ...dispatchProps.actions,
            showRHSPlugin: () => {
                if (showRHSAction) {
                    showRHSAction();
                }
            },
        },
    };
}

export default connect(mapStateToProps, mapDispatchToProps, mergeProps)(SidebarButtons);
