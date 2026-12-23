// The actions of a task row that need a confirmation, a toast with "undo" or a delay: complete,
// decline, ask for help and delete. Moved out of todo_item.jsx so that the row stays readable.

import {useState, useRef, useCallback, useEffect} from 'react';
import {useDispatch} from 'react-redux';

import {getDeleteConfirmMessage} from '../../utils';
import {closeIssue, openReasonModal} from '../../actions';
import {useTranslate} from '../../i18n';
import {cancelPending, flushPending, schedulePending} from '../../pending_close';
import {REASON_DECLINE, REASON_HELP} from '../../reason';

const UNDO_DELAY_MS = 5000;
const COMPLETE_ANIMATION_MS = 1000;

export default function useItemActions({issue, complete, remove, openTodoToast, isReceivedTask, isSentTask, foreignUserName}) {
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

    // Declining and asking for help are confirmed in a popup, where the reason or comment is typed.
    const declineTodo = useCallback(() => {
        dispatch(openReasonModal({kind: REASON_DECLINE, issueId: issue.id}));
    }, [dispatch, issue.id]);

    const handleRequestHelp = useCallback(() => {
        dispatch(openReasonModal({kind: REASON_HELP, issueId: issue.id, userName: foreignUserName}));
    }, [dispatch, foreignUserName, issue.id]);

    const removeTodo = useCallback(() => {
        // Deleting a request that was not accepted declines it, so it asks for the reason too.
        if (isReceivedTask && !issue.accepted) {
            declineTodo();
            return;
        }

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
    }, [declineTodo, dispatch, foreignUserName, isReceivedTask, isSentTask, issue.accepted, issue.id, remove, openTodoToast, t, undoRemoveTodo]);

    return {done, hidden, startComplete, declineTodo, handleRequestHelp, removeTodo};
}
