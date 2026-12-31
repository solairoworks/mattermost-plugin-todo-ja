// Added in this fork: how many open tasks a user has, shown when choosing who to give a task to.

import React, {createContext, useCallback, useContext, useState} from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getCurrentUserId} from 'mattermost-redux/selectors/entities/users';

import {useTranslate} from '../../i18n';
import {getDueColors} from '../../selectors';
import {formatTaskCount, listDueCounts, listRankCounts} from '../../task_counts';
import {getProfilePicture} from '../../utils';
import LineIcon from '../icons/line_icon';
import RankBadge from '../task_meta/rank_badge';
import DetailRow from '../task_view/detail_row';

import {useUserDisplayName} from './user_display_name';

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
                    className={`todo-task-count__badge${color ? '' : ' todo-task-count__none'}`}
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
            {key ? <RankBadge rank={key}/> : <span className='todo-task-count__badge todo-task-count__none'>{t('todo.task_count.no_rank')}</span>}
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
            <span className='todo-task-count__item'>
                <LineIcon
                    name='tasks'
                    size={12}
                />
                {formatTaskCount(t, count)}
            </span>
            {listDueCounts(count, true).length > 0 && (
                <span className='todo-task-count__group'>
                    <LineIcon
                        name='calendar'
                        size={12}
                    />
                    <DueCounts
                        count={count}
                        urgentOnly={true}
                    />
                </span>
            )}
        </div>
    );
};

TaskCountLine.propTypes = {
    userID: PropTypes.string,
};

const UserCounts = ({count}) => {
    const t = useTranslate();

    return (
        <>
            <DetailRow
                icon='tasks'
                label={t('todo.task_count.count')}
            >
                {formatTaskCount(t, count)}
            </DetailRow>
            {count.total > 0 && (
                <>
                    <DetailRow
                        icon='flag'
                        label={t('todo.task_count.rank')}
                    >
                        <span className='todo-task-count'><RankCounts count={count}/></span>
                    </DetailRow>
                    <DetailRow
                        icon='calendar'
                        label={t('todo.task_count.due')}
                    >
                        <span className='todo-task-count'><DueCounts count={count}/></span>
                    </DetailRow>
                </>
            )}
        </>
    );
};

UserCounts.propTypes = {
    count: PropTypes.object.isRequired,
};

// ChosenUser is the profile picture and the name, like UserChip of the task lists. UserChip only
// knows the people Mattermost has loaded, which leaves out members of teams the viewer is not in.
const ChosenUser = ({user}) => {
    const t = useTranslate();
    const currentUserId = useSelector(getCurrentUserId);
    const displayName = useUserDisplayName(user);
    const name = user.id === currentUserId ? t('todo.item.you') : displayName;
    const [failed, setFailed] = useState(false);
    const onError = useCallback(() => setFailed(true), []);
    const picture = failed ? '' : getProfilePicture(user);

    return (
        <div className='todo-user-chip todo-task-count-panel__name'>
            {picture ? (
                <img
                    className='todo-user-chip__picture'
                    src={picture}
                    alt=''
                    onError={onError}
                />
            ) : (
                <span
                    className='todo-user-chip__picture todo-user-chip__picture--blank'
                    aria-hidden='true'
                >
                    {name.charAt(0)}
                </span>
            )}
            <span>{name}</span>
        </div>
    );
};

ChosenUser.propTypes = {
    user: PropTypes.object.isRequired,
};

// TaskCountPanel lists the chosen users with their tasks by rank and by due date. It looks like
// the details of a task in the task lists.
export const TaskCountPanel = ({users}) => {
    const t = useTranslate();
    const counts = useContext(TaskCountsContext);
    const known = users.filter((user) => counts[user.id]);
    if (known.length === 0) {
        return null;
    }

    return (
        <div className='todo-task-count-panel'>
            <div className='todo-task-count-panel__heading'>
                <LineIcon name='tasks'/>
                {t('todo.task_count.heading')}
            </div>
            <div className='todo-task-count-panel__users'>
                {known.map((user) => (
                    <div
                        key={user.id}
                        className='todo-detail'
                    >
                        <ChosenUser user={user}/>
                        <UserCounts count={counts[user.id]}/>
                    </div>
                ))}
            </div>
        </div>
    );
};

TaskCountPanel.propTypes = {
    users: PropTypes.array.isRequired,
};
