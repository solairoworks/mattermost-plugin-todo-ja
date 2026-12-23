// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {remove, complete, accept, decline, telemetry, cardFollowUp, startReassign} from '../../actions';
import {getInIssues, getSiteURL, getEnabledRanks, isDeclineReasonRequired, isHistoryEnabled} from '../../selectors';

import PostTypeTodo from './post_type_todo';

function mapStateToProps(state, ownProps) {
    const inIssues = getInIssues(state) || [];
    const issueId = ownProps.post?.props?.issueID || ownProps.post?.props?.issueId;

    return {
        ...ownProps,
        inIssues,
        enabledRanks: getEnabledRanks(state),
        requireDeclineReason: isDeclineReasonRequired(state),
        historyEnabled: isHistoryEnabled(state),
        siteURL: getSiteURL(state),
        pendingAnswer: inIssues.some((issue) => issue.id === issueId),
    };
}

function mapDispatchToProps(dispatch) {
    return {
        actions: bindActionCreators({
            remove,
            complete,
            accept,
            decline,
            telemetry,
            cardFollowUp,
            startReassign,
        }, dispatch),
    };
}

export default connect(mapStateToProps, mapDispatchToProps)(PostTypeTodo);
