// Added in this fork: the rank and due date shown above the title of a task.

import React from 'react';
import PropTypes from 'prop-types';

import {hasTaskMeta, isPastDue} from '../../task_meta';

import DueLabel from './due_label';
import RankBadge from './rank_badge';

import './task_meta.scss';

// active is false for finished tasks (history), which are never shown as overdue.
export default function TaskMetaLine({meta, active}) {
    if (!hasTaskMeta(meta)) {
        return null;
    }

    return (
        <div className='todo-meta-line'>
            <RankBadge rank={meta.rank}/>
            <DueLabel
                dueDate={meta.dueDate}
                dueTime={meta.dueTime}
                overdue={Boolean(active) && isPastDue(meta.dueDate, meta.dueTime)}
            />
        </div>
    );
}

TaskMetaLine.propTypes = {
    meta: PropTypes.shape({
        dueDate: PropTypes.string,
        dueTime: PropTypes.string,
        rank: PropTypes.string,
    }),
    active: PropTypes.bool,
};
