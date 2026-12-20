// Added in this fork: the row of a notification card that shows the due date and rank.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {formatDue, hasTaskMeta} from '../../task_meta';
import RankBadge from '../task_meta/rank_badge';

const metaShape = PropTypes.shape({
    dueDate: PropTypes.string,
    dueTime: PropTypes.string,
    rank: PropTypes.string,
});

// Changed shows "old → new" when the value of an edited task changed, and the value otherwise.
function Changed({oldValue, newValue, render, style}) {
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

export default function CardMetaRow({meta, oldMeta, icon, style}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);

    // A change that only removes values still needs the row, to show "old → none".
    if (!hasTaskMeta(meta) && !hasTaskMeta(oldMeta)) {
        return null;
    }

    const dueText = formatDue(locale, meta.dueDate, meta.dueTime);
    const oldDueText = oldMeta ? formatDue(locale, oldMeta.dueDate, oldMeta.dueTime) : '';
    const oldRank = oldMeta ? oldMeta.rank : '';
    const showDue = Boolean(dueText || oldDueText);
    const showRank = Boolean(meta.rank || oldRank);

    return (
        <div style={style.row}>
            {icon}
            <span style={style.metaText}>
                {showDue && (
                    <span style={style.metaItem}>
                        {t('todo.post.due_label') + ' '}
                        <Changed
                            oldValue={oldDueText}
                            newValue={dueText}
                            render={(text) => text}
                            style={style}
                        />
                    </span>
                )}
                {showRank && (
                    <span style={style.metaItem}>
                        {t('todo.post.rank_label') + ' '}
                        <Changed
                            oldValue={oldRank}
                            newValue={meta.rank}
                            render={(rank) => <RankBadge rank={rank}/>}
                            style={style}
                        />
                    </span>
                )}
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
