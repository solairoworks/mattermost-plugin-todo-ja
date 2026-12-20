// Added in this fork: shows the due date and time of a task.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {formatDue} from '../../task_meta';

import './task_meta.scss';

export function ClockIcon() {
    return (
        <svg
            width='12'
            height='12'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden='true'
        >
            <circle
                cx='12'
                cy='12'
                r='10'
            />
            <polyline points='12 6 12 12 16 14'/>
        </svg>
    );
}

export default function DueLabel({dueDate, dueTime, overdue}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);
    if (!dueDate) {
        return null;
    }

    const text = formatDue(locale, dueDate, dueTime);
    return (
        <span
            className={'todo-due' + (overdue ? ' todo-due--overdue' : '')}
            title={overdue ? t('todo.item.overdue') : null}
        >
            <ClockIcon/>
            <span>{t('todo.item.due', {date: text})}</span>
        </span>
    );
}

DueLabel.propTypes = {
    dueDate: PropTypes.string,
    dueTime: PropTypes.string,
    overdue: PropTypes.bool,
};
