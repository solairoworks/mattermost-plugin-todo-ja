import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {getCurrentUser} from 'mattermost-redux/selectors/entities/users';

import {add, openAssigneeModal, openTodoToast, removeAssignee} from 'actions';
import {getMessage, getPostID, getAddCardPrefill, getAssignee, getCurrentTeamRoute, isAddCardVisible} from 'selectors';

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
        assignee: getAssignee(state),
        currentUsername: (getCurrentUser(state) || {}).username || '',
    };
}

const mapDispatchToProps = (dispatch) => bindActionCreators({
    removeAssignee,
    submit: add,
    openAssigneeModal,
    openTodoToast,
}, dispatch);

export default connect(mapStateToProps, mapDispatchToProps)(AddIssue);
