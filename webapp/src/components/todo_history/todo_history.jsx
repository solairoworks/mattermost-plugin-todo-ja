import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {changeOpacity, makeStyleFromTheme} from 'mattermost-redux/utils/theme_utils';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {handleFormattedTextClick} from '../../utils';
import {useDisplayNames} from '../../user_display';
import PostPermalink from '../todo_item/post_permalink';
import TaskRows from '../task_meta/task_rows';
import {getTaskMeta} from '../../task_meta';

import {filterHistoryEntries, HistoryViewName, DeletedViewName} from './history_utils';

const PostUtils = window.PostUtils;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDateTime(timestamp, locale) {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = ('0' + date.getMinutes()).substr(-2);
    const formattedDate = locale === 'ja' ? `${year}年${date.getMonth() + 1}月${day}日` : `${MONTHS[date.getMonth()]} ${day}, ${year}`;
    return {date: formattedDate, time: `${hours}:${minutes}`};
}

function HistoryItem({entry, theme, siteURL}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);
    const style = getStyle(theme);
    const displayName = useDisplayNames([entry.user, entry.actor]);

    const message = PostUtils.messageHtmlToComponent(PostUtils.formatText(entry.message || '', {siteURL}));
    const description = PostUtils.messageHtmlToComponent(PostUtils.formatText(entry.description || '', {siteURL}));

    const statusLabel = t(`todo.history.status.${entry.status}`);
    const closed = formatDateTime(entry.closed_at, locale);
    const created = formatDateTime(entry.create_at, locale);

    let relation = '';
    if (entry.user && entry.list === 'out') {
        relation = t('todo.history.sent_to', {user: displayName(entry.user)});
    } else if (entry.user && entry.list === 'in') {
        relation = t('todo.history.received_from', {user: displayName(entry.user)});
    }

    const badgeStyle = entry.status === 'completed' ? style.badgeCompleted : style.badgeDeleted;

    return (
        <div className='todo-item todo-item--history'>
            <div
                className='todo-text'
                onClick={handleFormattedTextClick}
                style={style.content}
            >
                <TaskRows
                    meta={getTaskMeta(entry)}
                    finished={true}
                    theme={theme}
                    title={<div style={entry.status === 'completed' ? style.messageCompleted : style.messageDeleted}>{message}</div>}
                    afterTitle={entry.postPermalink && <PostPermalink postPermalink={entry.postPermalink}/>}
                    description={entry.description ? <div style={style.description}>{description}</div> : null}
                />
                <div
                    className='light'
                    style={style.subtitle}
                >
                    <span style={badgeStyle}>{statusLabel}</span>
                    {`${closed.date} ${closed.time}`}
                    {entry.actor && ` · ${t('todo.history.by', {user: displayName(entry.actor)})}`}
                </div>
                <div
                    className='light'
                    style={style.subtitle}
                >
                    {relation && `${relation} · `}
                    {t('todo.history.created_at', {date: created.date, time: created.time})}
                </div>
            </div>
        </div>
    );
}

HistoryItem.propTypes = {
    entry: PropTypes.object.isRequired,
    theme: PropTypes.object.isRequired,
    siteURL: PropTypes.string.isRequired,
};

function TodoHistory({entries, retentionDays, list, view, theme, siteURL}) {
    const t = useTranslate();
    const style = getStyle(theme);

    if (!retentionDays) {
        return (
            <div
                className='todo-history-notice'
                style={style.notice}
            >
                {t('todo.history.disabled')}
            </div>
        );
    }

    const filtered = filterHistoryEntries(entries, list, view);

    return (
        <div>
            <div
                className='todo-history-notice'
                style={style.notice}
            >
                {t('todo.history.retention', {days: retentionDays})}
            </div>
            {filtered.length === 0 ? (
                <div style={style.empty}>
                    {t(view === HistoryViewName ? 'todo.history.empty.history' : 'todo.history.empty.deleted')}
                </div>
            ) : filtered.map((entry) => (
                <HistoryItem
                    key={`${entry.id}_${entry.closed_at}`}
                    entry={entry}
                    theme={theme}
                    siteURL={siteURL}
                />
            ))}
        </div>
    );
}

TodoHistory.propTypes = {
    entries: PropTypes.arrayOf(PropTypes.object).isRequired,
    retentionDays: PropTypes.number.isRequired,
    list: PropTypes.string.isRequired,
    view: PropTypes.oneOf([HistoryViewName, DeletedViewName]).isRequired,
    theme: PropTypes.object.isRequired,
    siteURL: PropTypes.string.isRequired,
};

const getStyle = makeStyleFromTheme((theme) => {
    const badge = {
        display: 'inline-block',
        marginRight: '6px',
        padding: '0 6px',
        fontSize: '11px',
        fontWeight: 600,
        fontStyle: 'normal',
        borderRadius: '10px',
    };
    return {
        content: {
            width: '100%',
        },
        messageCompleted: {
            textDecoration: 'line-through',
            color: changeOpacity(theme.centerChannelColor, 0.72),
        },
        messageDeleted: {
            color: changeOpacity(theme.centerChannelColor, 0.56),
        },
        description: {
            marginTop: 4,
            fontSize: 12,
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
        subtitle: {
            marginTop: '4px',
            fontStyle: 'italic',
            fontSize: '12px',
        },
        badgeCompleted: {
            ...badge,
            backgroundColor: changeOpacity(theme.onlineIndicator || '#06d6a0', 0.16),
            color: theme.onlineIndicator || '#06d6a0',
        },
        badgeDeleted: {
            ...badge,
            backgroundColor: changeOpacity(theme.errorTextColor || '#d24b4e', 0.12),
            color: theme.errorTextColor || '#d24b4e',
        },
        notice: {
            fontSize: '12px',
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
        empty: {
            textAlign: 'center',
            padding: '48px 40px',
            fontSize: '14px',
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
    };
});

export default TodoHistory;
