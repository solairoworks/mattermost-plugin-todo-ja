import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {autocompleteUsers, fetchTaskCounts, closeAssigneeModal, setAssignees, removeAssignee, removeEditingTodo, changeAssignee} from 'actions';
import {isAssigneeModalVisible, subMenu, getEditingTodo, getAssignees} from 'selectors';

import AssigneeModal from './assignee_modal';

const mapStateToProps = (state) => ({
    visible: isAssigneeModalVisible(state),
    subMenu: subMenu(state),
    editingTodo: getEditingTodo(state),
    currentAssignees: getAssignees(state),
});

const mapDispatchToProps = (dispatch) => bindActionCreators({
    changeAssignee,
    removeEditingTodo,
    setAssignees,
    removeAssignee,
    close: closeAssigneeModal,
    autocompleteUsers,
    fetchTaskCounts,
}, dispatch);

export default connect(mapStateToProps, mapDispatchToProps)(AssigneeModal);
