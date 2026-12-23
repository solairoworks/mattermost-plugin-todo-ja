// Added in this fork: the task ID shown at the right end of a task row, to tell apart tasks that
// share a title. Tasks made before task IDs existed show nothing.

import React from 'react';
import PropTypes from 'prop-types';

import {formatTaskId} from '../../task_meta';

import './task_view.scss';

export default function TaskId({number}) {
    const taskId = formatTaskId(number);
    if (!taskId) {
        return null;
    }
    return <span className='todo-card__id'>{taskId}</span>;
}

TaskId.propTypes = {
    number: PropTypes.number,
};
