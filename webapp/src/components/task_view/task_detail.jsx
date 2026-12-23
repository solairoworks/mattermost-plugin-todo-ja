// Added in this fork: the details of a task that open when its row is clicked. The open tasks and
// the history show the same rows: description, when it was requested (or added) and accepted, the
// due date, the last edit, how it was closed, and a link to the original post. The buttons of an
// open task are the children.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {formatDateTimeCompact, formatDueCompact, getElapsedDays} from '../../task_dates';
import LineIcon from '../icons/line_icon';
import PostPermalink from '../todo_item/post_permalink';

import DetailRow from './detail_row';
import {RELATION_SELF} from './relation_label';
import UserChip from './user_chip';

import './task_view.scss';

export default function TaskDetail({relation, description, createdAt, acceptAt, dueDate, dueTime, editedBy, editedAt, legacyEdited, permalink, closed, declineReason, showElapsed, children}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);
    const elapsed = showElapsed ? getElapsedDays(createdAt) : 0;

    return (
        <div className='todo-detail'>
            {description && (
                <div className='todo-detail__description'>
                    <span className='todo-detail__description-icon'>
                        <LineIcon name='description'/>
                    </span>
                    <div className='todo-detail__description-body todo-text'>{description}</div>
                </div>
            )}
            <DetailRow
                icon='clock'
                label={t(relation === RELATION_SELF ? 'todo.detail.added' : 'todo.detail.requested')}
            >
                {formatDateTimeCompact(locale, createdAt)}
                {elapsed > 0 && <span className='todo-detail__sub'>{t('todo.detail.elapsed', {n: elapsed})}</span>}
            </DetailRow>
            {acceptAt > 0 && (
                <DetailRow
                    icon='approved'
                    label={t('todo.detail.accepted')}
                >
                    {formatDateTimeCompact(locale, acceptAt)}
                </DetailRow>
            )}
            <DetailRow
                icon='calendar'
                label={t('todo.detail.due')}
            >
                {dueDate ? formatDueCompact(locale, dueDate, dueTime) : t('todo.detail.no_due')}
            </DetailRow>
            {editedBy && (
                <DetailRow
                    icon='edit'
                    label={t('todo.detail.last_edit')}
                >
                    <UserChip username={editedBy}/>
                    {editedAt > 0 && <span className='todo-detail__sub'>{formatDateTimeCompact(locale, editedAt)}</span>}
                </DetailRow>
            )}
            {!editedBy && legacyEdited && (
                <DetailRow
                    icon='edit'
                    label={t('todo.detail.last_edit')}
                >
                    {t('todo.item.edited_by_receiver')}
                </DetailRow>
            )}
            {closed && (
                <DetailRow
                    icon={closed.status === 'completed' ? 'approved' : 'declined'}
                    label={t(`todo.detail.closed.${closed.status}`)}
                >
                    {formatDateTimeCompact(locale, closed.at)}
                </DetailRow>
            )}
            {closed && closed.actor && (
                <DetailRow
                    icon='user'
                    label={t(`todo.detail.closed_by.${closed.status}`)}
                >
                    <UserChip username={closed.actor}/>
                </DetailRow>
            )}
            {declineReason && (
                <DetailRow
                    icon='comment'
                    label={t('todo.detail.decline_reason')}
                >
                    <span className='todo-detail__note'>{declineReason}</span>
                </DetailRow>
            )}
            {permalink && (
                <DetailRow
                    icon='link'
                    label={t('todo.detail.source')}
                >
                    <PostPermalink postPermalink={permalink}/>
                </DetailRow>
            )}
            {children}
        </div>
    );
}

TaskDetail.propTypes = {
    relation: PropTypes.string.isRequired,
    description: PropTypes.node,
    createdAt: PropTypes.number,
    acceptAt: PropTypes.number,
    dueDate: PropTypes.string,
    dueTime: PropTypes.string,
    editedBy: PropTypes.string,
    editedAt: PropTypes.number,
    legacyEdited: PropTypes.bool,
    permalink: PropTypes.string,
    closed: PropTypes.shape({
        status: PropTypes.oneOf(['completed', 'deleted', 'declined']).isRequired,
        at: PropTypes.number,
        actor: PropTypes.string,
    }),
    declineReason: PropTypes.string,
    showElapsed: PropTypes.bool,
    children: PropTypes.node,
};
