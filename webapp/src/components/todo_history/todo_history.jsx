import React, {useMemo, useState} from 'react';
import PropTypes from 'prop-types';

import {changeOpacity, makeStyleFromTheme} from 'mattermost-redux/utils/theme_utils';

import {useTranslate} from '../../i18n';
import {
    HISTORY_SORTS,
    NOTHING_EXPANDED,
    SORT_CLOSED,
    areAllExpanded,
    loadSort,
    saveSort,
    sortHistory,
    toggleAll,
    toggleExpanded,
} from '../../task_sort';
import ListToolbar from '../task_view/list_toolbar';

import HistoryItem from './history_item';
import {filterHistoryEntries, HistoryViewName, DeletedViewName} from './history_utils';

function TodoHistory({entries, retentionDays, list, view, theme, siteURL}) {
    const t = useTranslate();
    const style = getStyle(theme);
    const [sort, setSort] = useState(() => loadSort('history', HISTORY_SORTS, SORT_CLOSED));
    const [expansion, setExpansion] = useState(NOTHING_EXPANDED);

    const filtered = useMemo(
        () => sortHistory(filterHistoryEntries(entries, list, view), sort),
        [entries, list, view, sort],
    );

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

    const entryKey = (entry) => `${entry.id}_${entry.closed_at}`;
    const keys = filtered.map(entryKey);
    const closedLabel = view === HistoryViewName ? 'todo.sort.closed' : 'todo.sort.deleted';
    const sortOptions = HISTORY_SORTS.map((value) => ({
        value,
        label: t(value === SORT_CLOSED ? closedLabel : `todo.sort.${value}`),
    }));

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
            ) : (
                <React.Fragment>
                    <ListToolbar
                        sortValue={sort}
                        sortOptions={sortOptions}
                        onSortChange={(value) => {
                            saveSort('history', value);
                            setSort(value);
                        }}
                        allExpanded={areAllExpanded(expansion, keys)}
                        onToggleAll={() => setExpansion((state) => toggleAll(state, keys))}
                    />
                    {filtered.map((entry) => (
                        <HistoryItem
                            key={entryKey(entry)}
                            entry={entry}
                            siteURL={siteURL}
                            expanded={expansion.ids.includes(entryKey(entry))}
                            onToggleExpand={() => setExpansion((state) => toggleExpanded(state, entryKey(entry)))}
                        />
                    ))}
                </React.Fragment>
            )}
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
    return {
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
