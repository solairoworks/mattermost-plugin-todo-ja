// Added in this fork: who a task came from or was given to, as an icon and a name. The icon says
// the direction: an inbox for a requested task, a paper plane for a task requested of someone,
// and a person for a task added by oneself (shown as "あなた").

import React from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {useDisplayName} from '../../user_display';
import LineIcon from '../icons/line_icon';

import './task_view.scss';

export const RELATION_RECEIVED = 'received';
export const RELATION_SENT = 'sent';
export const RELATION_SELF = 'self';

const ICONS = {
    [RELATION_RECEIVED]: 'inbox',
    [RELATION_SENT]: 'send',
    [RELATION_SELF]: 'user',
};

// getRelation tells which of the three a task is, from the list being shown and the fields of the
// task that the server sends.
export function getRelation(issue, list) {
    if (!issue.user) {
        return RELATION_SELF;
    }
    if (list === 'in' || issue.list === 'out') {
        return RELATION_RECEIVED;
    }
    return RELATION_SENT;
}

export default function RelationLabel({relation, username}) {
    const t = useTranslate();
    const displayName = useDisplayName(username);
    const name = relation === RELATION_SELF ? t('todo.item.you') : displayName;

    return (
        <span
            className={`todo-relation todo-relation--${relation}`}
            title={t(`todo.item.relation.${relation}`)}
        >
            <LineIcon name={ICONS[relation]}/>
            <span className='todo-relation__name'>{name}</span>
        </span>
    );
}

RelationLabel.propTypes = {
    relation: PropTypes.oneOf([RELATION_RECEIVED, RELATION_SENT, RELATION_SELF]).isRequired,
    username: PropTypes.string,
};
