import React, {useEffect} from 'react';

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

    useEffect(() => {
        let clear: (() => void) | null = null;
        if (todoToast) {
            const timer = setTimeout(() => {
                closeTodoToast();
            }, TOAST_DURATION_MS);

            clear = () => clearTimeout(timer);
        }

        return () => {
            if (clear) {
                clear();
            }
        };
    }, [todoToast, closeTodoToast]);

    if (!todoToast || !todoToast.message) {
        return null;
    }

    const handleUndo = () => {
        if (todoToast.undo) {
            todoToast.undo();
        }
        closeTodoToast();
    };

    return (
        <div className='TodoToast'>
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
                onClick={closeTodoToast}
            >
                <CompassIcon icon='close'/>
            </button>
        </div>
    );
};

export default TodoToast;
