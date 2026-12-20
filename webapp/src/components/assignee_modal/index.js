import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {autocompleteUsers, closeAssigneeModal, getAssignee, removeAssignee, removeEditingTodo, changeAssignee} from 'actions';
import {isAssigneeModalVisible, subMenu, getEditingTodo, getAssignee as getCurrentAssignee} from 'selectors';

import AssigneeModal from './assignee_modal';

const mapStateToProps = (state) => ({
    visible: isAssigneeModalVisible(state),
    subMenu: subMenu(state),
    editingTodo: getEditingTodo(state),
    currentAssignee: getCurrentAssignee(state),
});

const mapDispatchToProps = (dispatch) => bindActionCreators({
    changeAssignee,
    removeEditingTodo,
    getAssignee,
    removeAssignee,
    close: closeAssigneeModal,
    autocompleteUsers,
}, dispatch);

export default connect(mapStateToProps, mapDispatchToProps)(AssigneeModal);
