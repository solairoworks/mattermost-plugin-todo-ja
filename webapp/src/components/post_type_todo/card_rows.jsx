// Added in this fork: the three rows shared by every notification card
// (title, description, and who asked whom).

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getCurrentUser} from 'mattermost-redux/selectors/entities/users';
import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {useTranslate} from '../../i18n';
import {useDisplayNames} from '../../user_display';

import {getCardRelation, isChanged, RELATION_NONE, RELATION_OWN} from './card_utils';
import CardMetaRow, {CardRank} from './card_meta_row';

const ICON_PATHS = {
    title: (
        <React.Fragment>
            <polyline points='9 11 12 14 22 4'/>
            <path d='M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'/>
        </React.Fragment>
    ),
    description: (
        <React.Fragment>
            <line
                x1='17'
                y1='10'
                x2='3'
                y2='10'
            />
            <line
                x1='21'
                y1='6'
                x2='3'
                y2='6'
            />
            <line
                x1='21'
                y1='14'
                x2='3'
                y2='14'
            />
            <line
                x1='17'
                y1='18'
                x2='3'
                y2='18'
            />
        </React.Fragment>
    ),
    due: (
        <React.Fragment>
            <circle
                cx='12'
                cy='12'
                r='10'
            />
            <polyline points='12 6 12 12 16 14'/>
        </React.Fragment>
    ),
    people: (
        <React.Fragment>
            <path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'/>
            <circle
                cx='9'
                cy='7'
                r='4'
            />
            <path d='M23 21v-2a4 4 0 0 0-3-3.87'/>
            <path d='M16 3.13a4 4 0 0 1 0 7.75'/>
        </React.Fragment>
    ),
};

function RowIcon({name, color}) {
    return (
        <svg
            width='16'
            height='16'
            viewBox='0 0 24 24'
            fill='none'
            stroke={color}
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            style={{flexShrink: 0, marginTop: '2px'}}
            aria-hidden='true'
        >
            {ICON_PATHS[name]}
        </svg>
    );
}

RowIcon.propTypes = {
    name: PropTypes.oneOf(['title', 'description', 'people', 'due']).isRequired,
    color: PropTypes.string.isRequired,
};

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

export default function CardRows({task, oldTodo, oldDescription, oldMeta, theme}) {
    const t = useTranslate();
    const currentUser = useSelector(getCurrentUser);
    const displayName = useDisplayNames([task.requester, task.assignee]);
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
        </div>
    );
}

CardRows.propTypes = {
    task: PropTypes.shape({
        todo: PropTypes.string,
        description: PropTypes.string,
        requester: PropTypes.string,
        assignee: PropTypes.string,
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
