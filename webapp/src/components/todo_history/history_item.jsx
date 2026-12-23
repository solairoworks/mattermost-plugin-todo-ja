// Added in this fork: a row of the history and of the deleted tasks. It looks like a row of the
// open tasks (see todo_item.jsx) and opens the same kind of details.

import React, {useState} from 'react';
import PropTypes from 'prop-types';
import {useDispatch, useSelector} from 'react-redux';

import {reopenIssue} from '../../actions';
import {getLocaleFromState, useTranslate} from '../../i18n';
import {formatShortDate} from '../../task_dates';
import {handleFormattedTextClick} from '../../utils';
import {getTaskMeta} from '../../task_meta';
import {useDisplayName} from '../../user_display';
import LineIcon from '../icons/line_icon';
import RankBadge from '../task_meta/rank_badge';
import IconButton from '../task_view/icon_button';
import RelationLabel, {RELATION_RECEIVED, RELATION_SELF, RELATION_SENT} from '../task_view/relation_label';
import TaskDetail from '../task_view/task_detail';
import TaskId from '../task_view/task_id';

import '../task_view/task_view.scss';

const PostUtils = window.PostUtils;

function renderMarkdown(text, siteURL) {
    return PostUtils.messageHtmlToComponent(PostUtils.formatText(text || '', {siteURL}));
}

// getHistoryRelation tells whether a closed task was requested of the user, requested by the user
// or added by the user.
export function getHistoryRelation(entry) {
    if (!entry.user) {
        return RELATION_SELF;
    }
    return entry.list === 'in' ? RELATION_RECEIVED : RELATION_SENT;
}

export default function HistoryItem({entry, siteURL, expanded, onToggleExpand}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);
    const meta = getTaskMeta(entry);
    const relation = getHistoryRelation(entry);
    const completed = entry.status === 'completed';
    const dispatch = useDispatch();
    const userName = useDisplayName(entry.user);
    const [reopening, setReopening] = useState(false);

    const handleReopen = async () => {
        // Reopening a received task tells the requester, so ask first.
        // eslint-disable-next-line no-alert
        if (relation === RELATION_RECEIVED && !window.confirm(t('todo.confirm.reopen.message', {user: userName}))) {
            return;
        }
        setReopening(true);
        const result = await dispatch(reopenIssue(entry.id));

        // On success the entry leaves the history, and this row with it.
        if (result.error) {
            setReopening(false);
        }
    };

    // Clicking a link must not open or close the details.
    const handleHeadClick = (e) => {
        if (e.target.closest('a, button, input, textarea')) {
            return;
        }
        onToggleExpand(entry.id);
    };

    const handleHeadKeyDown = (e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onToggleExpand(entry.id);
        }
    };

    return (
        <div className={`todo-card todo-card--history todo-card--${relation}` + (expanded ? ' todo-card--open' : '')}>
            <div
                className='todo-card__head'
                role='button'
                tabIndex={0}
                aria-expanded={Boolean(expanded)}
                onClick={handleHeadClick}
                onKeyDown={handleHeadKeyDown}
            >
                <div className='todo-card__line1'>
                    <span className={'todo-card__status' + (completed ? '' : ' todo-card__status--closed')}>
                        <LineIcon
                            name={completed ? 'approved' : 'declined'}
                            size={15}
                        />
                    </span>
                    <RankBadge rank={meta.rank}/>
                    <div
                        className='todo-card__title todo-text'
                        onClick={handleFormattedTextClick}
                    >
                        {renderMarkdown(entry.message, siteURL)}
                    </div>
                </div>
                <div className='todo-card__line2'>
                    <RelationLabel
                        relation={relation}
                        username={entry.user}
                    />
                    <span className='todo-card__dot'>{'・'}</span>
                    <span>{t('todo.history.closed_line', {date: formatShortDate(locale, entry.closed_at), status: t(`todo.history.status.${entry.status}`)})}</span>
                    <TaskId number={entry.number}/>
                </div>
            </div>
            {expanded && (
                <TaskDetail
                    relation={relation}
                    description={entry.description ? renderMarkdown(entry.description, siteURL) : null}
                    createdAt={entry.create_at}
                    acceptAt={entry.accept_at}
                    dueDate={meta.dueDate}
                    dueTime={meta.dueTime}
                    editedBy={entry.edited_by}
                    editedAt={entry.edited_at}
                    legacyEdited={false}
                    permalink={entry.postPermalink}
                    closed={{status: entry.status, at: entry.closed_at, actor: entry.actor}}
                    declineReason={entry.decline_reason}
                    showElapsed={false}
                >
                    {entry.restorable && !reopening && (
                        <div className='todo-detail__buttons'>
                            <IconButton
                                variant='primary'
                                icon='undo'
                                label={t('todo.history.reopen')}
                                onClick={handleReopen}
                            />
                        </div>
                    )}
                </TaskDetail>
            )}
        </div>
    );
}

HistoryItem.propTypes = {
    entry: PropTypes.object.isRequired,
    siteURL: PropTypes.string.isRequired,
    expanded: PropTypes.bool,
    onToggleExpand: PropTypes.func.isRequired,
};
