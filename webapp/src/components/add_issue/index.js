import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {getCurrentUser} from 'mattermost-redux/selectors/entities/users';
import {getTeammateNameDisplaySetting} from 'mattermost-redux/selectors/entities/preferences';

import {add, openAssigneeModal, openTodoToast, removeAssignee, setAssignees} from 'actions';
import {getMessage, getPostID, getAddCardPrefill, getAssignees, getCurrentTeamRoute, isAddCardVisible} from 'selectors';

import AddIssue from './add_issue';

function mapStateToProps(state) {
    const postID = getPostID(state);

    const prefill = getAddCardPrefill(state);
    let postPermalink = '';
    if (prefill) {
        postPermalink = prefill.postPermalink || '';
    } else if (postID) {
        postPermalink = `${getCurrentTeamRoute(state)}pl/${postID}`;
    }

    const message = getMessage(state);

    return {
        visible: isAddCardVisible(state),
        prefill,
        message,
        postPermalink,
        postID: getPostID(state),
        assignees: getAssignees(state),
        teammateNameDisplay: getTeammateNameDisplaySetting(state),
        currentUsername: (getCurrentUser(state) || {}).username || '',
    };
}

const mapDispatchToProps = (dispatch) => bindActionCreators({
    removeAssignee,
    setAssignees,
    submit: add,
    openAssigneeModal,
    openTodoToast,
}, dispatch);

export default connect(mapStateToProps, mapDispatchToProps)(AddIssue);
