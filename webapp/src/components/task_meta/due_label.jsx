// Added in this fork: shows the due date and time of a task (the clock icon is drawn by the row).

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {formatDue} from '../../task_meta';

import './task_meta.scss';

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
            <span>{t('todo.item.due', {date: text})}</span>
        </span>
    );
}

DueLabel.propTypes = {
    dueDate: PropTypes.string,
    dueTime: PropTypes.string,
    overdue: PropTypes.bool,
};
