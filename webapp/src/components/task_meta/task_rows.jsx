// Added in this fork: the rows of a task in the lists and the history, laid out like the
// notification card (icon + rank + title, icon + description, icon + due date).

import React from 'react';
import PropTypes from 'prop-types';

import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {isPastDue} from '../../task_meta';
import RowIcon from '../icons/row_icon';

import DueLabel from './due_label';
import RankBadge from './rank_badge';

import './task_meta.scss';

// finished is true for tasks in the history, which are never shown as overdue.
export default function TaskRows({meta, finished, title, afterTitle, description, theme}) {
    const iconColor = changeOpacity(theme.centerChannelColor, 0.56);
    const overdue = !finished && isPastDue(meta.dueDate, meta.dueTime);

    return (
        <div className='todo-rows'>
            <div className='todo-rows__row'>
                <RowIcon
                    name='title'
                    color={iconColor}
                />
                {meta.rank && <RankBadge rank={meta.rank}/>}
                <div className='todo-rows__body'>{title}</div>
            </div>
            {afterTitle}
            {description && (
                <div className='todo-rows__row'>
                    <RowIcon
                        name='description'
                        color={iconColor}
                    />
                    <div className='todo-rows__body'>{description}</div>
                </div>
            )}
            {meta.dueDate && (
                <div className='todo-rows__row'>
                    <RowIcon
                        name='due'
                        color={iconColor}
                    />
                    <DueLabel
                        dueDate={meta.dueDate}
                        dueTime={meta.dueTime}
                        overdue={overdue}
                    />
                </div>
            )}
        </div>
    );
}

TaskRows.propTypes = {
    meta: PropTypes.shape({
        dueDate: PropTypes.string,
        dueTime: PropTypes.string,
        rank: PropTypes.string,
    }).isRequired,
    finished: PropTypes.bool,
    title: PropTypes.node,
    afterTitle: PropTypes.node,
    description: PropTypes.node,
    theme: PropTypes.object.isRequired,
};
