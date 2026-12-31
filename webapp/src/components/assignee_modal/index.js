import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {getCurrentTeamId} from 'mattermost-redux/selectors/entities/teams';

import {autocompleteTeamUsers, fetchTaskCounts, closeAssigneeModal, setAssignees, removeAssignee, removeEditingTodo, changeAssignee} from 'actions';
import {isAssigneeModalVisible, subMenu, getEditingTodo, getAssignees} from 'selectors';

import AssigneeModal from './assignee_modal';

const mapStateToProps = (state) => ({
    visible: isAssigneeModalVisible(state),
    subMenu: subMenu(state),
    editingTodo: getEditingTodo(state),
    currentAssignees: getAssignees(state),
    currentTeamId: getCurrentTeamId(state),
});

const mapDispatchToProps = (dispatch) => bindActionCreators({
    changeAssignee,
    removeEditingTodo,
    setAssignees,
    removeAssignee,
    close: closeAssigneeModal,
    autocompleteTeamUsers,
    fetchTaskCounts,
}, dispatch);

export default connect(mapStateToProps, mapDispatchToProps)(AssigneeModal);
