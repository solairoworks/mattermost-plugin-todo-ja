// Added in this fork: the open tasks of the list being shown: the requests waiting for approval,
// the tasks in progress, the sort order and "expand all". Moved out of sidebar_right.jsx.

import React, {useMemo, useState} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {
    ACTIVE_SORTS,
    NOTHING_EXPANDED,
    SORT_DUE,
    areAllExpanded,
    loadSort,
    saveSort,
    sortIssues,
    toggleAll,
    toggleExpanded,
} from '../../task_sort';
import CompassIcon from '../icons/compassIcons';
import ToDoIssues from '../todo_issues';
import ListToolbar from '../task_view/list_toolbar';

const InListName = 'in';

const HEADER_ICON_STYLE = {
    fontSize: 18,
    marginLeft: 2,
};

function SectionHeader({open, label, onClick}) {
    return (
        <div
            className='todo-separator'
            onClick={onClick}
        >
            <CompassIcon
                style={HEADER_ICON_STYLE}
                icon={open ? 'chevron-down' : 'chevron-right'}
            />
            <div>{label}</div>
        </div>
    );
}

SectionHeader.propTypes = {
    open: PropTypes.bool.isRequired,
    label: PropTypes.string.isRequired,
    onClick: PropTypes.func.isRequired,
};

export default function ActiveTasks({todos, inboxList, list, theme, siteURL, actions}) {
    const t = useTranslate();
    const [showInbox, setShowInbox] = useState(true);
    const [showMy, setShowMy] = useState(true);
    const [sort, setSort] = useState(() => loadSort('active', ACTIVE_SORTS, SORT_DUE));
    const [expansion, setExpansion] = useState(NOTHING_EXPANDED);

    const sortedInbox = useMemo(() => sortIssues(inboxList, sort), [inboxList, sort]);
    const sortedTodos = useMemo(() => sortIssues(todos, sort), [todos, sort]);

    const hasInbox = inboxList.length > 0;
    const showTodos = !hasInbox || (showMy && todos.length > 0);
    const visibleIds = [
        ...(hasInbox && showInbox ? sortedInbox : []),
        ...(showTodos ? sortedTodos : []),
    ].map((issue) => issue.id);

    const handleSortChange = (value) => {
        saveSort('active', value);
        setSort(value);
    };

    const toggleInbox = () => {
        actions.telemetry('toggle_inbox', {action: showInbox ? 'collapse' : 'expand'});
        setShowInbox(!showInbox);
    };

    const toggleMy = () => {
        actions.telemetry('toggle_my', {action: showMy ? 'collapse' : 'expand'});
        setShowMy(!showMy);
    };

    const issueProps = {
        theme,
        siteURL,
        remove: actions.remove,
        complete: actions.complete,
        accept: actions.accept,
        decline: actions.decline,
        bump: actions.bump,
        requestHelp: actions.requestHelp,
        isExpanded: (id) => expansion.ids.includes(id),
        onToggleExpand: (id) => setExpansion((state) => toggleExpanded(state, id)),
    };

    return (
        <div>
            {visibleIds.length > 0 && (
                <ListToolbar
                    sortValue={sort}
                    sortOptions={ACTIVE_SORTS.map((value) => ({value, label: t(`todo.sort.${value}`)}))}
                    onSortChange={handleSortChange}
                    allExpanded={areAllExpanded(expansion, visibleIds)}
                    onToggleAll={() => setExpansion((state) => toggleAll(state, visibleIds))}
                />
            )}
            {hasInbox && (
                <div>
                    <SectionHeader
                        open={showInbox}
                        label={t('todo.rhs.incoming_todos_count', {count: inboxList.length})}
                        onClick={toggleInbox}
                    />
                    {showInbox && (
                        <ToDoIssues
                            {...issueProps}
                            issues={sortedInbox}
                            list={InListName}
                        />
                    )}
                </div>
            )}
            {hasInbox && todos.length > 0 && (
                <SectionHeader
                    open={showMy}
                    label={t('todo.rhs.my_todos_count', {count: todos.length})}
                    onClick={toggleMy}
                />
            )}
            {showTodos && (
                <ToDoIssues
                    {...issueProps}
                    issues={sortedTodos}
                    list={list}
                />
            )}
        </div>
    );
}

ActiveTasks.propTypes = {
    todos: PropTypes.array.isRequired,
    inboxList: PropTypes.array.isRequired,
    list: PropTypes.string.isRequired,
    theme: PropTypes.object.isRequired,
    siteURL: PropTypes.string.isRequired,
    actions: PropTypes.shape({
        remove: PropTypes.func.isRequired,
        complete: PropTypes.func.isRequired,
        accept: PropTypes.func.isRequired,
        decline: PropTypes.func,
        bump: PropTypes.func.isRequired,
        requestHelp: PropTypes.func,
        telemetry: PropTypes.func.isRequired,
    }).isRequired,
};
