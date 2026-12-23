// The actions of a task row that need a confirmation, a toast with "undo" or a delay: complete,
// decline, ask for help and delete. Moved out of todo_item.jsx so that the row stays readable.

import {useState, useRef, useCallback, useEffect} from 'react';
import {useDispatch} from 'react-redux';

import {getDeleteConfirmMessage} from '../../utils';
import {
    closeIssue,
    decline as declineAction,
    requestHelp as requestHelpAction,
} from '../../actions';
import {useTranslate} from '../../i18n';
import {cancelPending, flushPending, schedulePending} from '../../pending_close';

const UNDO_DELAY_MS = 5000;
const COMPLETE_ANIMATION_MS = 1000;

export default function useItemActions({issue, complete, decline, remove, requestHelp, openTodoToast, isReceivedTask, isSentTask, foreignUserName}) {
    const t = useTranslate();
    const dispatch = useDispatch();

    const [done, setDone] = useState(false);
    const [hidden, setHidden] = useState(false);
    const animationTimeout = useRef(null);

    // Leaving the list, the view or the sidebar ends the time to undo: what is waiting is sent now.
    useEffect(() => {
        return () => {
            clearTimeout(animationTimeout.current);
            flushPending(issue.id);
        };
    }, [issue.id]);

    const undoRemoveTodo = useCallback(() => {
        cancelPending(issue.id);
        setHidden(false);
    }, [issue.id]);

    const undoCompleteTodo = useCallback(() => {
        clearTimeout(animationTimeout.current);
        cancelPending(issue.id);
        setHidden(false);
        setDone(false);
    }, [issue.id]);

    // startComplete shows the task as done for a moment, then hides it with the undo toast. It is
    // completed when the time to undo is over.
    const startComplete = useCallback(() => {
        const id = issue.id;
        setDone(true);
        schedulePending(id, () => dispatch(closeIssue(id, complete, undoCompleteTodo)), COMPLETE_ANIMATION_MS + UNDO_DELAY_MS);
        clearTimeout(animationTimeout.current);
        animationTimeout.current = setTimeout(() => {
            openTodoToast({icon: 'check', message: t('todo.toast.completed'), undo: undoCompleteTodo});
            setHidden(true);
        }, COMPLETE_ANIMATION_MS);
    }, [complete, dispatch, issue.id, openTodoToast, t, undoCompleteTodo]);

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

        openTodoToast({icon: 'trash-can-outline', message: t('todo.toast.deleted'), undo: undoRemoveTodo});
        setHidden(true);
        const id = issue.id;
        schedulePending(id, () => dispatch(closeIssue(id, remove, undoRemoveTodo)), UNDO_DELAY_MS);
    }, [dispatch, foreignUserName, isReceivedTask, isSentTask, issue.id, remove, openTodoToast, t, undoRemoveTodo]);

    return {done, hidden, startComplete, declineTodo, handleRequestHelp, removeTodo};
}
