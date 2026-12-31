// Added in this fork: how many open tasks a user has, shown when choosing who to give a task to.

import React, {createContext, useContext} from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {useTranslate} from '../../i18n';
import {getDueColors} from '../../selectors';
import {formatTaskCount, listDueCounts, listRankCounts} from '../../task_counts';
import RankBadge from '../task_meta/rank_badge';

import UserDisplayName from './user_display_name';

import './task_count.scss';

// TaskCountsContext holds {userID: {total, pending, ranks, due}}. No number is shown outside of it.
export const TaskCountsContext = createContext({});

const DueCounts = ({count, urgentOnly}) => {
    const t = useTranslate();
    const colors = useSelector(getDueColors);

    return listDueCounts(count, urgentOnly).map(({key, count: number}) => {
        const color = colors[key];
        return (
            <span
                key={key}
                className='todo-task-count__item'
            >
                <span
                    className={color ? 'todo-task-count__due' : ''}
                    style={color ? {color: color.color, backgroundColor: color.background} : null}
                >
                    {t(`todo.task_count.due.${key}`)}
                </span>
                {number}
            </span>
        );
    });
};

DueCounts.propTypes = {
    count: PropTypes.object.isRequired,
    urgentOnly: PropTypes.bool,
};

const RankCounts = ({count}) => {
    const t = useTranslate();

    return listRankCounts(count).map(({key, count: number}) => (
        <span
            key={key}
            className='todo-task-count__item'
        >
            {key ? <RankBadge rank={key}/> : <span>{t('todo.task_count.no_rank')}</span>}
            {number}
        </span>
    ));
};

RankCounts.propTypes = {
    count: PropTypes.object.isRequired,
};

// TaskCountLine is the second line of a user in the list: the number of tasks, and how many of
// them are overdue or due today.
export const TaskCountLine = ({userID}) => {
    const t = useTranslate();
    const count = useContext(TaskCountsContext)[userID];
    if (!count) {
        return null;
    }

    return (
        <div className='todo-task-count todo-task-count--line'>
            <span>{formatTaskCount(t, count)}</span>
            <DueCounts
                count={count}
                urgentOnly={true}
            />
        </div>
    );
};

TaskCountLine.propTypes = {
    userID: PropTypes.string,
};

// TaskCountPanel lists the chosen users with their tasks by rank and by due date.
export const TaskCountPanel = ({users}) => {
    const t = useTranslate();
    const counts = useContext(TaskCountsContext);
    const known = users.filter((user) => counts[user.id]);
    if (known.length === 0) {
        return null;
    }

    return (
        <div className='todo-task-count-panel'>
            {known.map((user) => {
                const count = counts[user.id];
                return (
                    <div
                        key={user.id}
                        className='todo-task-count-panel__user'
                    >
                        <div className='todo-task-count-panel__head'>
                            <span className='todo-task-count-panel__name'><UserDisplayName user={user}/></span>
                            <span className='todo-task-count-panel__total'>{formatTaskCount(t, count)}</span>
                        </div>
                        {count.total > 0 && (
                            <>
                                <div className='todo-task-count todo-task-count--titled'>
                                    <span className='todo-task-count__title'>{t('todo.task_count.rank')}</span>
                                    <RankCounts count={count}/>
                                </div>
                                <div className='todo-task-count todo-task-count--titled'>
                                    <span className='todo-task-count__title'>{t('todo.task_count.due')}</span>
                                    <DueCounts count={count}/>
                                </div>
                            </>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

TaskCountPanel.propTypes = {
    users: PropTypes.array.isRequired,
};
