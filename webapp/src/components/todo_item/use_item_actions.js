// The actions of a task row that need a confirmation, a toast with "undo" or a delay: complete,
// decline, ask for help and delete. Moved out of todo_item.jsx so that the row stays readable.

import {useState, useRef, useCallback, useEffect} from 'react';
import {useDispatch} from 'react-redux';

import {getDeleteConfirmMessage} from '../../utils';
import {
    decline as declineAction,
    requestHelp as requestHelpAction,
} from '../../actions';
import {useTranslate} from '../../i18n';

const UNDO_DELAY_MS = 5000;
const COMPLETE_ANIMATION_MS = 1000;

export default function useItemActions({issue, complete, decline, remove, requestHelp, openTodoToast, isReceivedTask, isSentTask, foreignUserName}) {
    const t = useTranslate();
    const dispatch = useDispatch();

    const [done, setDone] = useState(false);
    const [hidden, setHidden] = useState(false);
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
        }, UNDO_DELAY_MS);
    }, [complete, openTodoToast, issue.id, t, undoCompleteTodo]);

    // startComplete shows the task as done for a moment, then completes it with the undo toast.
    const startComplete = useCallback(() => {
        setDone(true);
        setTimeout(completeToast, COMPLETE_ANIMATION_MS);
    }, [completeToast]);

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
        }, UNDO_DELAY_MS);
    }, [foreignUserName, isReceivedTask, isSentTask, issue.id, remove, openTodoToast, t, undoRemoveTodo]);

    return {done, setDone, hidden, completeToast, startComplete, declineTodo, handleRequestHelp, removeTodo};
}
