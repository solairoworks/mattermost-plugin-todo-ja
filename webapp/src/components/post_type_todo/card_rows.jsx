// Added in this fork: the three rows shared by every notification card
// (title, description, and who asked whom).

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getCurrentUser} from 'mattermost-redux/selectors/entities/users';
import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {useTranslate} from '../../i18n';
import {useDisplayNames} from '../../user_display';
import RowIcon from '../icons/row_icon';

import {getCardRelation, isChanged, RELATION_NONE, RELATION_OWN} from './card_utils';
import CardMetaRow, {CardRank} from './card_meta_row';

function ChangedText({oldValue, newValue, style, mutedStyle}) {
    if (!isChanged(oldValue, newValue)) {
        return <span style={style}>{newValue}</span>;
    }
    return (
        <span style={style}>
            <span style={mutedStyle}>{oldValue}</span>
            {' → '}
            {newValue}
        </span>
    );
}

ChangedText.propTypes = {
    oldValue: PropTypes.string,
    newValue: PropTypes.string,
    style: PropTypes.object,
    mutedStyle: PropTypes.object,
};

// The comment of a help request or the reason for declining.
function NoteRow({label, text, iconColor, style}) {
    return (
        <div style={style.row}>
            <RowIcon
                name='comment'
                color={iconColor}
            />
            <span style={style.description}>{`${label} ${text}`}</span>
        </div>
    );
}

NoteRow.propTypes = {
    label: PropTypes.string.isRequired,
    text: PropTypes.string.isRequired,
    iconColor: PropTypes.string.isRequired,
    style: PropTypes.object.isRequired,
};

export default function CardRows({task, oldTodo, oldDescription, oldMeta, theme}) {
    const t = useTranslate();
    const currentUser = useSelector(getCurrentUser);
    const assignees = task.assignees || [];
    const displayName = useDisplayNames([task.requester, task.assignee, ...assignees.map((to) => to.username)]);
    const style = getStyle(theme);
    const iconColor = changeOpacity(theme.centerChannelColor, 0.56);

    const relation = getCardRelation(task.requester, task.assignee);
    const currentUsername = currentUser ? currentUser.username : '';
    const renderPerson = (username) => {
        const label = username === currentUsername ? t('todo.post.you') : t('todo.post.person', {name: displayName(username)});
        return (
            <span title={`@${username}`}>
                {label}
            </span>
        );
    };

    const hasDescription = Boolean(task.description) || Boolean(oldDescription);

    return (
        <div style={style.rows}>
            <div style={style.row}>
                <RowIcon
                    name='title'
                    color={iconColor}
                />
                <CardRank
                    rank={task.meta.rank}
                    oldRank={oldMeta ? oldMeta.rank : ''}
                    style={style}
                />
                <ChangedText
                    oldValue={oldTodo}
                    newValue={task.todo}
                    style={style.title}
                    mutedStyle={style.removed}
                />
                {task.taskId && <span style={style.taskId}>{task.taskId}</span>}
            </div>
            <div style={style.row}>
                <RowIcon
                    name='description'
                    color={iconColor}
                />
                {hasDescription ? (
                    <ChangedText
                        oldValue={oldDescription}
                        newValue={task.description}
                        style={style.description}
                        mutedStyle={style.removed}
                    />
                ) : (
                    <span style={style.empty}>{t('todo.post.no_description')}</span>
                )}
            </div>
            {relation !== RELATION_NONE && (
                <div style={style.row}>
                    <RowIcon
                        name='people'
                        color={iconColor}
                    />
                    <span style={style.relation}>
                        {relation === RELATION_OWN ? t('todo.post.own_task') : (
                            <React.Fragment>
                                {renderPerson(task.requester)}
                                {' → '}
                                {renderPerson(task.assignee)}
                            </React.Fragment>
                        )}
                    </span>
                </div>
            )}
            {assignees.map((to) => (
                <div
                    key={to.username}
                    style={style.row}
                >
                    <RowIcon
                        name='people'
                        color={iconColor}
                    />
                    <span style={style.relation}>{renderPerson(to.username)}</span>
                    {to.taskId && <span style={style.taskId}>{to.taskId}</span>}
                </div>
            ))}
            <CardMetaRow
                meta={task.meta}
                oldMeta={oldMeta}
                style={style}
                icon={(
                    <RowIcon
                        name='due'
                        color={iconColor}
                    />
                )}
            />
            {task.comment && (
                <NoteRow
                    label={t('todo.post.comment_label')}
                    text={task.comment}
                    iconColor={iconColor}
                    style={style}
                />
            )}
            {task.declineReason && (
                <NoteRow
                    label={t('todo.post.decline_reason_label')}
                    text={task.declineReason}
                    iconColor={iconColor}
                    style={style}
                />
            )}
        </div>
    );
}

CardRows.propTypes = {
    task: PropTypes.shape({
        todo: PropTypes.string,
        description: PropTypes.string,
        requester: PropTypes.string,
        assignee: PropTypes.string,
        taskId: PropTypes.string,
        comment: PropTypes.string,
        declineReason: PropTypes.string,
        assignees: PropTypes.arrayOf(PropTypes.shape({
            username: PropTypes.string.isRequired,
            taskId: PropTypes.string,
        })),
        meta: PropTypes.object.isRequired,
    }).isRequired,
    oldTodo: PropTypes.string,
    oldDescription: PropTypes.string,
    oldMeta: PropTypes.object,
    theme: PropTypes.object.isRequired,
};

function getStyle(theme) {
    return {
        rows: {
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
        },
        row: {
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
        },
        title: {
            fontWeight: 600,
            color: theme.centerChannelColor,
            wordBreak: 'break-word',
        },
        description: {
            fontSize: '13px',
            color: changeOpacity(theme.centerChannelColor, 0.8),
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
        },
        taskId: {
            marginLeft: 'auto',
            flexShrink: 0,
            fontSize: '12px',
            fontWeight: 600,
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
        removed: {
            color: changeOpacity(theme.centerChannelColor, 0.56),
            textDecoration: 'line-through',
        },
        empty: {
            fontSize: '13px',
            fontStyle: 'italic',
            color: changeOpacity(theme.centerChannelColor, 0.48),
        },
        relation: {
            fontSize: '13px',
            color: changeOpacity(theme.centerChannelColor, 0.8),
        },
        metaText: {
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: '12px',
            fontSize: '13px',
            color: changeOpacity(theme.centerChannelColor, 0.8),
        },
        rank: {
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            whiteSpace: 'nowrap',
        },
        metaItem: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
        },
    };
}
