// Added in this fork: the due date row and the rank shown before the title of a notification card.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {formatDue} from '../../task_meta';
import RankBadge from '../task_meta/rank_badge';

const metaShape = PropTypes.shape({
    dueDate: PropTypes.string,
    dueTime: PropTypes.string,
    rank: PropTypes.string,
});

// Changed shows "old → new" when the value of an edited task changed, and the value otherwise.
export function Changed({oldValue, newValue, render, style}) {
    const t = useTranslate();
    if (!oldValue || oldValue === newValue) {
        return <span>{newValue ? render(newValue) : null}</span>;
    }
    return (
        <span>
            <span style={style.removed}>{render(oldValue)}</span>
            {' → '}
            {newValue ? render(newValue) : t('todo.post.none')}
        </span>
    );
}

Changed.propTypes = {
    oldValue: PropTypes.string,
    newValue: PropTypes.string,
    render: PropTypes.func.isRequired,
    style: PropTypes.object.isRequired,
};

// CardRank is the rank shown between the title icon and the title, as a colored badge. An edit
// shows "old → new" at the same place.
export function CardRank({rank, oldRank, style}) {
    if (!rank && !oldRank) {
        return null;
    }
    return (
        <span style={style.rank}>
            <Changed
                oldValue={oldRank || ''}
                newValue={rank}
                render={(value) => <RankBadge rank={value}/>}
                style={style}
            />
        </span>
    );
}

CardRank.propTypes = {
    rank: PropTypes.string,
    oldRank: PropTypes.string,
    style: PropTypes.object.isRequired,
};

export default function CardMetaRow({meta, oldMeta, icon, style}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);

    const dueText = formatDue(locale, meta.dueDate, meta.dueTime);
    const oldDueText = oldMeta ? formatDue(locale, oldMeta.dueDate, oldMeta.dueTime) : '';

    // A change that only removes the due date still needs the row, to show "old → none".
    if (!dueText && !oldDueText) {
        return null;
    }

    return (
        <div style={style.row}>
            {icon}
            <span style={style.metaText}>
                <span style={style.metaItem}>
                    {t('todo.post.due_label') + ' '}
                    <Changed
                        oldValue={oldDueText}
                        newValue={dueText}
                        render={(text) => text}
                        style={style}
                    />
                </span>
            </span>
        </div>
    );
}

CardMetaRow.propTypes = {
    meta: metaShape.isRequired,
    oldMeta: metaShape,
    icon: PropTypes.node.isRequired,
    style: PropTypes.object.isRequired,
};
