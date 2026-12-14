import React, {useEffect, useRef, useCallback} from 'react';

import CompassIcon from '../../components/icons/compassIcons';
import {useTranslate} from '../../i18n';
import Button from '../buttons/button';

import './todo_toast.scss';

export type TodoToastProps = {
    todoToast: {
        icon?: string;
        message: string;
        undo?: () => void;
    } | null;
    closeTodoToast: () => void;
};

const TOAST_DURATION_MS = 5000;

const TodoToast = ({todoToast, closeTodoToast}: TodoToastProps) => {
    const t = useTranslate();
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = useCallback(() => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    useEffect(() => {
        clearTimer();
        if (todoToast && todoToast.message) {
            timerRef.current = setTimeout(() => {
                timerRef.current = null;
                if (typeof closeTodoToast === 'function') {
                    closeTodoToast();
                }
            }, TOAST_DURATION_MS);
        }

        return () => {
            clearTimer();
        };
    }, [todoToast, closeTodoToast, clearTimer]);

    const handleClose = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        clearTimer();
        if (typeof closeTodoToast === 'function') {
            closeTodoToast();
        }
    }, [clearTimer, closeTodoToast]);

    const handleUndo = useCallback((e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        clearTimer();
        if (todoToast && typeof todoToast.undo === 'function') {
            todoToast.undo();
        }
        if (typeof closeTodoToast === 'function') {
            closeTodoToast();
        }
    }, [clearTimer, todoToast, closeTodoToast]);

    if (!todoToast || !todoToast.message) {
        return null;
    }

    return (
        <div
            className='TodoToast'
            role='status'
            aria-live='polite'
        >
            <div className='TodoToast__content'>
                {todoToast.icon && (
                    <CompassIcon
                        icon={todoToast.icon}
                        className='TodoToast__icon'
                    />
                )}
                <span className='TodoToast__message'>
                    {todoToast.message}
                </span>
            </div>
            {todoToast.undo && (
                <Button
                    className='TodoToast__undo'
                    emphasis='link'
                    size='xsmall'
                    onClick={handleUndo}
                >
                    {t('todo.toast.undo')}
                </Button>
            )}
            <button
                type='button'
                className='TodoToast__close style--none'
                aria-label='Close'
                onClick={handleClose}
            >
                <CompassIcon icon='close'/>
            </button>
        </div>
    );
};

export default TodoToast;
