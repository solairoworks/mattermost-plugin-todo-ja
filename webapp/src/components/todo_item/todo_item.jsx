import React, {useState, useEffect} from 'react';
import PropTypes from 'prop-types';

import CompleteButton from '../buttons/complete';
import AcceptButton from '../buttons/accept';
import {
    canComplete,
    canRemove,
    canAccept,
    canBump,
    canAssign,
    handleFormattedTextClick,
} from '../../utils';
import Button from '../../widget/buttons/button';
import {useTranslate} from '../../i18n';
import {formatAge} from '../../task_dates';
import {useDisplayName} from '../../user_display';

import RankBadge from '../task_meta/rank_badge';
import useTaskMeta from '../task_meta/use_task_meta';
import DueBadge from '../task_view/due_badge';
import IconButton from '../task_view/icon_button';
import RelationLabel, {getRelation, RELATION_RECEIVED, RELATION_SENT} from '../task_view/relation_label';
import TaskDetail from '../task_view/task_detail';
import TaskId from '../task_view/task_id';

import TaskEditForm from './task_edit_form';
import useItemActions from './use_item_actions';

import '../task_view/task_view.scss';

const PostUtils = window.PostUtils; // import the post utilities

function renderMarkdown(text, siteURL) {
    return PostUtils.messageHtmlToComponent(PostUtils.formatText(text, {siteURL}));
}

function TodoItem(props) {
    const {issue, theme, siteURL, accept, decline, complete, list, remove, bump, requestHelp, openTodoToast, setEditingTodo, editIssue, expanded, onToggleExpand} = props;
    const t = useTranslate();
    const foreignUserName = useDisplayName(issue.user);

    const [editTodo, setEditTodo] = useState(false);
    const [message, setMessage] = useState(issue.message);
    const [description, setDescription] = useState(issue.description);
    const [issueMeta, meta, setMeta] = useTaskMeta(issue);

    useEffect(() => {
        setMessage(issue.message);
        setDescription(issue.description);
    }, [issue.message, issue.description]);

    const relation = getRelation(issue, list);
    const isReceivedTask = relation === RELATION_RECEIVED;
    const isSentTask = relation === RELATION_SENT;
    const showAcceptControls = canAccept(list) && !issue.accepted;
    const allowAssignControl = !isReceivedTask && canAssign(list, issue);

    const {done, hidden, startComplete, declineTodo, handleRequestHelp, removeTodo} = useItemActions({
        issue,
        complete,
        decline,
        remove,
        requestHelp,
        openTodoToast,
        isReceivedTask,
        isSentTask,
        foreignUserName,
    });

    const saveEditedTodo = () => {
        setEditTodo(false);
        editIssue(issue.id, message, description, meta);
    };

    const editAssignee = () => {
        setEditingTodo(issue.id);
        props.openAssigneeModal();
    };

    // Clicking a link, the checkbox or a button must not open or close the details.
    const handleHeadClick = (e) => {
        if (e.target.closest('a, button, input, textarea')) {
            return;
        }
        onToggleExpand(issue.id);
    };

    const handleHeadKeyDown = (e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onToggleExpand(issue.id);
        }
    };

    const classes = [
        'todo-card',
        `todo-card--${relation}`,
        showAcceptControls ? 'todo-card--pending' : '',
        expanded ? 'todo-card--open' : '',
        done ? 'todo-card--done' : '',
        hidden ? 'todo-card--hidden' : '',
    ].filter(Boolean).join(' ');

    if (editTodo) {
        return (
            <div className={classes}>
                <TaskEditForm
                    theme={theme}
                    message={message}
                    setMessage={setMessage}
                    description={description}
                    setDescription={setDescription}
                    meta={meta}
                    setMeta={setMeta}
                    initialMeta={issueMeta}
                    onSave={saveEditedTodo}
                    onCancel={() => setEditTodo(false)}
                />
            </div>
        );
    }

    return (
        <div className={classes}>
            <div
                className='todo-card__head'
                role='button'
                tabIndex={0}
                aria-expanded={Boolean(expanded)}
                onClick={handleHeadClick}
                onKeyDown={handleHeadKeyDown}
            >
                <div className='todo-card__line1'>
                    {canComplete(list) && (
                        <CompleteButton
                            active={done}
                            theme={theme}
                            onComplete={startComplete}
                        />
                    )}
                    <RankBadge rank={issueMeta.rank}/>
                    <div
                        className='todo-card__title todo-text'
                        onClick={handleFormattedTextClick}
                    >
                        {renderMarkdown(issue.message, siteURL)}
                    </div>
                    <DueBadge
                        dueDate={issueMeta.dueDate}
                        dueTime={issueMeta.dueTime}
                    />
                </div>
                <div className='todo-card__line2'>
                    <RelationLabel
                        relation={relation}
                        username={issue.user}
                    />
                    {isSentTask && !issue.accepted && (
                        <React.Fragment>
                            <span className='todo-card__dot'>{'・'}</span>
                            <span className='todo-card__pending-label'>{t('todo.item.pending')}</span>
                        </React.Fragment>
                    )}
                    <span className='todo-card__dot'>{'・'}</span>
                    <span>{formatAge(t, issue.create_at)}</span>
                    <TaskId number={issue.number}/>
                </div>
            </div>
            {showAcceptControls && (
                <div className='todo-card__accept'>
                    <AcceptButton
                        issueId={issue.id}
                        accept={accept}
                    />
                    <Button
                        emphasis='tertiary'
                        size='xsmall'
                        onClick={declineTodo}
                    >
                        {t('todo.button.decline')}
                    </Button>
                </div>
            )}
            {expanded && (
                <TaskDetail
                    relation={relation}
                    description={issue.description ? renderMarkdown(issue.description, siteURL) : null}
                    createdAt={issue.create_at}
                    acceptAt={issue.accept_at}
                    dueDate={issueMeta.dueDate}
                    dueTime={issueMeta.dueTime}
                    editedBy={issue.edited_by}
                    editedAt={issue.edited_at}
                    legacyEdited={Boolean(issue.edited_by_receiver)}
                    permalink={issue.postPermalink}
                    showElapsed={true}
                >
                    <div className='todo-detail__buttons'>
                        {canComplete(list) && (
                            <IconButton
                                variant='primary'
                                icon='check'
                                label={t('todo.item.action.complete')}
                                onClick={startComplete}
                            />
                        )}
                        {canBump(list, issue.list) && (
                            <IconButton
                                icon='bell'
                                label={t('todo.item.menu.bump')}
                                onClick={() => bump(issue.id)}
                            />
                        )}
                        <IconButton
                            icon='edit'
                            label={t('todo.item.menu.edit')}
                            onClick={() => setEditTodo(true)}
                        />
                        {allowAssignControl && (
                            <IconButton
                                icon='assign'
                                label={t('todo.item.menu.assign')}
                                onClick={editAssignee}
                            />
                        )}
                        {isReceivedTask && (
                            <IconButton
                                icon='help'
                                label={t('todo.item.menu.help')}
                                onClick={handleRequestHelp}
                            />
                        )}
                        <span className='todo-detail__spacer'/>
                        {canRemove(list, issue.list) && (
                            <IconButton
                                variant='danger'
                                icon='trash'
                                label={t('todo.item.menu.delete')}
                                onClick={removeTodo}
                            />
                        )}
                    </div>
                </TaskDetail>
            )}
        </div>
    );
}

TodoItem.propTypes = {
    remove: PropTypes.func.isRequired,
    issue: PropTypes.object.isRequired,
    theme: PropTypes.object.isRequired,
    siteURL: PropTypes.string.isRequired,
    complete: PropTypes.func.isRequired,
    accept: PropTypes.func.isRequired,
    decline: PropTypes.func,
    bump: PropTypes.func.isRequired,
    requestHelp: PropTypes.func,
    list: PropTypes.string.isRequired,
    editIssue: PropTypes.func.isRequired,
    openAssigneeModal: PropTypes.func.isRequired,
    setEditingTodo: PropTypes.func.isRequired,
    openTodoToast: PropTypes.func.isRequired,
    expanded: PropTypes.bool,
    onToggleExpand: PropTypes.func.isRequired,
};

export default TodoItem;
