import React from 'react';
import PropTypes from 'prop-types';

import AssigneeForm from './assignee_form';

const AssigneeModal = (
    {
        visible,
        close,
        autocompleteUsers,
        fetchTaskCounts,
        theme,
        setAssignees,
        removeAssignee,
        removeEditingTodo,
        changeAssignee,
        editingTodo,
        currentAssignees,
    },
) => {
    if (!visible) {
        return null;
    }

    return (
        <AssigneeForm
            autocompleteUsers={autocompleteUsers}
            fetchTaskCounts={fetchTaskCounts}
            changeAssignee={changeAssignee}
            close={close}
            currentAssignees={currentAssignees}
            editingTodo={editingTodo}
            setAssignees={setAssignees}
            removeAssignee={removeAssignee}
            removeEditingTodo={removeEditingTodo}
            theme={theme}
        />
    );
};

AssigneeModal.propTypes = {
    visible: PropTypes.bool.isRequired,
    close: PropTypes.func.isRequired,
    theme: PropTypes.object.isRequired,
    autocompleteUsers: PropTypes.func.isRequired,
    fetchTaskCounts: PropTypes.func.isRequired,
    setAssignees: PropTypes.func.isRequired,
    editingTodo: PropTypes.string,
    currentAssignees: PropTypes.array.isRequired,
    removeAssignee: PropTypes.func.isRequired,
    removeEditingTodo: PropTypes.func.isRequired,
    changeAssignee: PropTypes.func.isRequired,
};

export default AssigneeModal;
