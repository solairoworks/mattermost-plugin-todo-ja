// Added in this fork: the due date label of a task row ("2日超過", "明日まで", "あと9日"). Its colors
// follow how close the due date is and are set in the System Console.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {useTranslate} from '../../i18n';
import {getDueColors} from '../../selectors';
import {formatDueLabel, getDueBand} from '../../task_dates';

import './task_view.scss';

export default function DueBadge({dueDate, dueTime}) {
    const t = useTranslate();
    const colors = useSelector(getDueColors);

    const info = getDueBand(dueDate, dueTime);
    if (!info) {
        return null;
    }

    const color = colors[info.band];
    return (
        <span
            className='todo-due-badge'
            style={{color: color.color, backgroundColor: color.background}}
        >
            {formatDueLabel(t, info, dueTime)}
        </span>
    );
}

DueBadge.propTypes = {
    dueDate: PropTypes.string,
    dueTime: PropTypes.string,
};
