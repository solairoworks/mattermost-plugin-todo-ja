import React, {useState, useRef, useCallback, useEffect} from 'react';
import PropTypes from 'prop-types';
import {useSelector, useDispatch} from 'react-redux';

import {changeOpacity, makeStyleFromTheme} from 'mattermost-redux/utils/theme_utils';
import TextareaAutosize from 'react-textarea-autosize';

import CompleteButton from '../buttons/complete';
import AcceptButton from '../buttons/accept';
import {
    canComplete,
    canRemove,
    canAccept,
    canBump,
    canAssign,
    getDeleteConfirmMessage,
    handleFormattedTextClick,
} from '../../utils';
import {
    decline as declineAction,
    requestHelp as requestHelpAction,
} from '../../actions';
import CompassIcon from '../icons/compassIcons';
import Menu from '../../widget/menu';
import MenuItem from '../../widget/menuItem';
import MenuWrapper from '../../widget/menuWrapper';
import Button from '../../widget/buttons/button';
import {getLocaleFromState, useTranslate} from '../../i18n';
import {useDisplayName} from '../../user_display';

import {FORM_KEY_ACTION, getFormKeyAction, getSubmitKeyLabel, hasTitle} from '../../form_keys';

import TaskMetaFields from '../task_meta/task_meta_fields';
import TaskRows from '../task_meta/task_rows';
import useTaskMeta from '../task_meta/use_task_meta';

import PostPermalink from './post_permalink';

const PostUtils = window.PostUtils; // import the post utilities

function TodoItem(props) {
    const {issue, theme, siteURL, accept, decline, complete, list, remove, bump, requestHelp, openTodoToast, openAssigneeModal, setEditingTodo, editIssue} = props;
    const t = useTranslate();
    const dispatch = useDispatch();
    const locale = useSelector(getLocaleFromState);
    const foreignUserName = useDisplayName(issue.user);

    const [done, setDone] = useState(false);
    const [editTodo, setEditTodo] = useState(false);
    const [message, setMessage] = useState(issue.message);
    const [description, setDescription] = useState(issue.description);
    const [issueMeta, meta, setMeta] = useTaskMeta(issue);
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const [hidden, setHidden] = useState(false);
    const [focusedField, setFocusedField] = useState('');
    const titleRef = useRef(null);
    const date = new Date(issue.create_at);
    const year = date.getFullYear();
    const month = MONTHS[date.getMonth()];
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = '0' + date.getMinutes();
    const seconds = '0' + date.getSeconds();
    const formattedTime = hours + ':' + minutes.substr(-2) + ':' + seconds.substr(-2);
    const formattedDate = locale === 'ja' ? `${year}年${date.getMonth() + 1}月${day}日` : `${month} ${day}, ${year}`;

    useEffect(() => {
        setMessage(issue.message);
        setDescription(issue.description);
    }, [issue.message, issue.description]);

    const style = getStyle(theme);

    const handleClick = (e) => handleFormattedTextClick(e);

    const htmlFormattedMessage = PostUtils.formatText(issue.message, {
        siteURL,
    });

    const htmlFormattedDescription = PostUtils.formatText(issue.description, {
        siteURL,
    });

    const issueMessage = PostUtils.messageHtmlToComponent(htmlFormattedMessage);
    const issueDescription = PostUtils.messageHtmlToComponent(htmlFormattedDescription);

    const isReceivedTask = Boolean(issue.user) && (list === 'in' || issue.list === 'out');
    const isSentTask = Boolean(issue.user) && (list === 'out' || issue.list === '' || issue.list === 'in');
    const showAcceptControls = canAccept(list) && !issue.accepted;
    const showDeclineControls = isReceivedTask && !issue.accepted;
    const showHelpControl = isReceivedTask;
    const allowAssignControl = !isReceivedTask && canAssign(list, issue);

    let listPositionMessage = '';
    let metaMessage = '';
    if (issue.user) {
        if (issue.list === '') {
            metaMessage = t('todo.item.sent_to_at', {user: foreignUserName, date: formattedDate, time: formattedTime});
            listPositionMessage = t('todo.item.position.accepted', {position: issue.position + 1});
        } else if (issue.list === 'in') {
            metaMessage = t('todo.item.sent_to_at', {user: foreignUserName, date: formattedDate, time: formattedTime});
            listPositionMessage = t('todo.item.position.inbox', {position: issue.position + 1});
        } else if (issue.list === 'out') {
            metaMessage = t('todo.item.received_from_at', {user: foreignUserName, date: formattedDate, time: formattedTime});
            listPositionMessage = '';
        } else {
            metaMessage = t('todo.item.created_at', {date: formattedDate, time: formattedTime});
        }
    }

    const listDiv = (
        <div
            className='light'
            style={style.subtitle}
        >
            {listPositionMessage}
        </div>
    );

    const onKeyDown = (e) => {
        const action = getFormKeyAction(e);
        if (action === FORM_KEY_ACTION.CANCEL) {
            setEditTodo(false);
            return;
        }
        if (action !== FORM_KEY_ACTION.SUBMIT) {
            return;
        }

        e.preventDefault();
        if (hasTitle(message)) {
            saveEditedTodo();
        } else if (titleRef.current) {
            titleRef.current.focus();
        }
    };

    const handleBlur = (field) => {
        setFocusedField((current) => (current === field ? '' : current));
    };

    const actionButtons = (
        <div className='todo-action-buttons'>
            {showAcceptControls && (
                <AcceptButton
                    issueId={issue.id}
                    accept={accept}
                />
            )}
        </div>
    );

    const completeTimeout = useRef(null);
    const removeTimeout = useRef(null);

    useEffect(() => {
        return () => {
            if (completeTimeout.current) {
                clearTimeout(completeTimeout.current);
            }
            if (removeTimeout.current) {
                clearTimeout(removeTimeout.current);
            }
        };
    }, []);

    const undoRemoveTodo = useCallback(() => {
        if (removeTimeout.current) {
            clearTimeout(removeTimeout.current);
            removeTimeout.current = null;
        }
        setHidden(false);
    }, []);

    const undoCompleteTodo = useCallback(() => {
        if (completeTimeout.current) {
            clearTimeout(completeTimeout.current);
            completeTimeout.current = null;
        }
        setHidden(false);
        setDone(false);
    }, []);

    const completeToast = useCallback(() => {
        if (completeTimeout.current) {
            clearTimeout(completeTimeout.current);
        }
        openTodoToast({icon: 'check', message: t('todo.toast.completed'), undo: undoCompleteTodo});

        setHidden(true);

        const targetIssueId = issue.id;
        completeTimeout.current = setTimeout(async () => {
            completeTimeout.current = null;
            const result = await complete(targetIssueId);
            if (result && result.error) {
                undoCompleteTodo();
            }
        }, 5000);
    }, [complete, openTodoToast, issue.id, t, undoCompleteTodo]);

    const completeButton = (
        <CompleteButton
            active={done}
            theme={theme}
            markAsDone={() => setDone(true)}
            completeToast={completeToast}
        />
    );

    const declineTodo = useCallback(async () => {
        const confirmFn = typeof window === 'undefined' ? null : window.confirm;
        const confirmMsg = t('todo.confirm.decline.message');

        // eslint-disable-next-line no-alert
        if (typeof confirmFn === 'function' && confirmFn(confirmMsg) === false) {
            return;
        }

        try {
            if (typeof decline === 'function') {
                await decline(issue.id);
            } else {
                await dispatch(declineAction(issue.id));
            }
            openTodoToast({icon: 'close-circle-outline', message: t('todo.toast.declined')});
        } catch (error) {
            // Keep item visible if decline fails
        }
    }, [decline, dispatch, issue.id, openTodoToast, t]);

    const handleRequestHelp = useCallback(async () => {
        const requesterName = foreignUserName;
        const confirmFn = typeof window === 'undefined' ? null : window.confirm;
        const confirmMsg = t('todo.confirm.help.message', {user: requesterName});

        // eslint-disable-next-line no-alert
        if (typeof confirmFn === 'function' && confirmFn(confirmMsg) === false) {
            return;
        }

        try {
            if (typeof requestHelp === 'function') {
                await requestHelp(issue.id);
            } else {
                await dispatch(requestHelpAction(issue.id));
            }
            openTodoToast({icon: 'help-circle-outline', message: t('todo.toast.help_sent', {user: requesterName})});
        } catch (error) {
            // Keep current state if help request fails
        }
    }, [dispatch, foreignUserName, issue.id, openTodoToast, requestHelp, t]);

    const removeTodo = useCallback(() => {
        const confirmFn = typeof window === 'undefined' ? null : window.confirm;
        const confirmMsg = getDeleteConfirmMessage(t, {isReceivedTask, isSentTask, requesterName: foreignUserName});

        // eslint-disable-next-line no-alert
        if (typeof confirmFn === 'function' && confirmFn(confirmMsg) === false) {
            return;
        }

        if (removeTimeout.current) {
            clearTimeout(removeTimeout.current);
        }
        openTodoToast({icon: 'trash-can-outline', message: t('todo.toast.deleted'), undo: undoRemoveTodo});
        setHidden(true);
        const targetIssueId = issue.id;
        removeTimeout.current = setTimeout(() => {
            removeTimeout.current = null;
            remove(targetIssueId).catch(undoRemoveTodo);
        }, 5000);
    }, [foreignUserName, isReceivedTask, isSentTask, issue.id, remove, openTodoToast, t, undoRemoveTodo]);

    const saveEditedTodo = () => {
        setEditTodo(false);
        editIssue(issue.id, message, description, meta);
    };

    const editAssignee = () => {
        setEditingTodo(issue.id);
        openAssigneeModal();
    };

    return (
        <div
            key={issue.id}
            className={`todo-item ${canComplete(list) ? '' : 'todo-item--no-checkbox'} ${done ? 'todo-item--done' : ''} ${hidden ? 'todo-item--hidden' : ''} `}
        >
            <div style={style.todoTopContent}>
                <div className='todo-item__content'>
                    {(canComplete(list)) && completeButton}
                    <div style={style.itemContent}>
                        {editTodo && (
                            <div>
                                <TextareaAutosize
                                    ref={titleRef}
                                    style={style.textareaResizeMessage}
                                    placeholder={t('todo.form.title_placeholder')}
                                    value={message}
                                    autoFocus={true}
                                    onKeyDown={(e) => onKeyDown(e)}
                                    onChange={(e) => setMessage(e.target.value)}
                                    onFocus={() => setFocusedField('title')}
                                    onBlur={() => handleBlur('title')}
                                />
                                <TextareaAutosize
                                    style={style.textareaResizeDescription}
                                    placeholder={t('todo.form.description_placeholder')}
                                    value={description}
                                    onKeyDown={(e) => onKeyDown(e)}
                                    onChange={(e) => setDescription(e.target.value)}
                                    onFocus={() => setFocusedField('description')}
                                    onBlur={() => handleBlur('description')}
                                />
                                {focusedField && (
                                    <div
                                        className='todoplugin-key-hint'
                                        style={style.keyHint}
                                    >
                                        {t(focusedField === 'title' ? 'todo.form.title_hint' : 'todo.form.description_hint', {key: getSubmitKeyLabel()})}
                                    </div>
                                )}
                                <TaskMetaFields
                                    value={meta}
                                    initial={issueMeta}
                                    onChange={setMeta}
                                />
                            </div>
                        )}

                        {!editTodo && (
                            <div
                                className='todo-text'
                                onClick={handleClick}
                            >
                                {issue.edited_by_receiver && (
                                    <div style={style.editedBadge}>
                                        {t('todo.item.edited_by_receiver')}
                                    </div>
                                )}
                                <TaskRows
                                    meta={issueMeta}
                                    theme={theme}
                                    title={issueMessage}
                                    afterTitle={issue.postPermalink && <PostPermalink postPermalink={issue.postPermalink}/>}
                                    description={issue.description ? <div style={style.description}>{issueDescription}</div> : null}
                                />
                                {(canRemove(list, issue.list) ||
                                canComplete(list) ||
                                showAcceptControls) &&
                                actionButtons}
                                {(issue.user) && (
                                    <div
                                        className='light'
                                        style={style.subtitle}
                                    >
                                        {metaMessage}
                                    </div>
                                )}
                                {listPositionMessage && listDiv}
                            </div>
                        )}
                    </div>
                </div>
                {!editTodo && (
                    <MenuWrapper>
                        <button className='todo-item__dots'>
                            <CompassIcon icon='dots-vertical'/>
                        </button>
                        <Menu position='left'>
                            {showAcceptControls && (
                                <MenuItem
                                    action={() => accept(issue.id)}
                                    text={t('todo.item.menu.accept')}
                                    icon='check'
                                />
                            )}
                            {showDeclineControls && (
                                <MenuItem
                                    action={declineTodo}
                                    text={t('todo.item.menu.decline')}
                                    icon='close-circle-outline'
                                />
                            )}
                            {canBump(list, issue.list) && (
                                <MenuItem
                                    text={t('todo.item.menu.bump')}
                                    icon='bell-outline'
                                    action={() => bump(issue.id)}
                                />
                            )}
                            <MenuItem
                                text={t('todo.item.menu.edit')}
                                icon='pencil-outline'
                                action={() => setEditTodo(true)}
                            />
                            {allowAssignControl && (
                                <MenuItem
                                    text={t('todo.item.menu.assign')}
                                    icon='account-plus-outline'
                                    action={editAssignee}
                                />
                            )}
                            {showHelpControl && (
                                <MenuItem
                                    text={t('todo.item.menu.help')}
                                    icon='help-circle-outline'
                                    action={handleRequestHelp}
                                />
                            )}
                            {canRemove(list, issue.list) && (
                                <MenuItem
                                    action={removeTodo}
                                    text={t('todo.item.menu.delete')}
                                    icon='trash-can-outline'
                                />
                            )}
                        </Menu>
                    </MenuWrapper>
                )}
            </div>
            {editTodo &&
            (
                <div
                    className='todoplugin-button-container'
                    style={style.buttons}
                >
                    <Button
                        emphasis='tertiary'
                        size='small'
                        onClick={() => setEditTodo(false)}
                    >
                        {t('todo.common.cancel')}
                    </Button>
                    <Button
                        emphasis='primary'
                        size='small'
                        onClick={saveEditedTodo}
                        disabled={!hasTitle(message)}
                    >
                        {t('todo.common.save')}
                    </Button>
                </div>
            )}
        </div>
    );
}

const getStyle = makeStyleFromTheme((theme) => {
    return {
        container: {
            padding: '8px 20px',
            display: 'flex',
            alignItems: 'flex-start',
        },
        itemContent: {
            width: '100%',
            display: 'flex',
            alignItems: 'center',
        },
        todoTopContent: {
            display: 'flex',
            justifyContent: 'space-between',
            flex: 1,
        },
        issueTitle: {
            color: theme.centerChannelColor,
            lineHeight: 1.7,
            fontWeight: 'bold',
        },
        subtitle: {
            marginTop: '4px',
            fontStyle: 'italic',
            fontSize: '13px',
        },
        editedBadge: {
            display: 'inline-block',
            marginBottom: '4px',
            padding: '1px 7px',
            fontSize: '11px',
            fontWeight: 600,
            borderRadius: '10px',
            backgroundColor: changeOpacity(theme.buttonBg, 0.14),
            color: theme.buttonBg,
        },
        message: {
            width: '100%',
            overflowWrap: 'break-word',
            whiteSpace: 'pre-wrap',
        },
        keyHint: {
            marginTop: 4,
            fontSize: 11,
            color: changeOpacity(theme.centerChannelColor, 0.56),
        },
        description: {
            marginTop: 4,
            fontSize: 12,
            color: changeOpacity(theme.centerChannelColor, 0.72),
        },
        buttons: {
            padding: '10px 0',
        },
        textareaResizeMessage: {
            border: 0,
            padding: 0,
            fontSize: 14,
            width: '100%',
            backgroundColor: 'transparent',
            resize: 'none',
            boxShadow: 'none',
        },
        textareaResizeDescription: {
            fontSize: 12,
            color: changeOpacity(theme.centerChannelColor, 0.72),
            marginTop: 1,
            border: 0,
            padding: 0,
            width: '100%',
            backgroundColor: 'transparent',
            resize: 'none',
            boxShadow: 'none',
        },
    };
});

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
};

export default TodoItem;
