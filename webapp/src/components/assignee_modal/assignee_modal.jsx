import React from 'react';
import PropTypes from 'prop-types';

import AssigneeForm from './assignee_form';

const AssigneeModal = (
    {
        visible,
        close,
        autocompleteTeamUsers,
        fetchTaskCounts,
        theme,
        setAssignees,
        removeAssignee,
        removeEditingTodo,
        changeAssignee,
        editingTodo,
        currentAssignees,
        currentTeamId,
    },
) => {
    if (!visible) {
        return null;
    }

    return (
        <AssigneeForm
            autocompleteTeamUsers={autocompleteTeamUsers}
            fetchTaskCounts={fetchTaskCounts}
            changeAssignee={changeAssignee}
            close={close}
            currentAssignees={currentAssignees}
            currentTeamId={currentTeamId}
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
    autocompleteTeamUsers: PropTypes.func.isRequired,
    fetchTaskCounts: PropTypes.func.isRequired,
    setAssignees: PropTypes.func.isRequired,
    editingTodo: PropTypes.string,
    currentAssignees: PropTypes.array.isRequired,
    currentTeamId: PropTypes.string.isRequired,
    removeAssignee: PropTypes.func.isRequired,
    removeEditingTodo: PropTypes.func.isRequired,
    changeAssignee: PropTypes.func.isRequired,
};

export default AssigneeModal;
