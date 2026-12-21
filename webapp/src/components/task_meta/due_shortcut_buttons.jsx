// Added in this fork: one-click buttons under the due date and due time inputs. The date buttons
// (today, this week end, last business day of the month, ...) and the times are set in the System
// Console.

import React, {useState} from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getLocaleFromState, useTranslate} from '../../i18n';
import {getBusinessCalendar, getDueDateShortcuts, getDueTimeShortcuts} from '../../selectors';
import {computeDueDateShortcuts, formatShortcutDate, isShortcutAvailable, splitDueDateShortcuts} from '../../due_shortcuts';

// DueShortcutButtons shows the date buttons and the time buttons. onChange receives the changed
// fields ({dueDate} or {dueTime}).
export default function DueShortcutButtons({dueDate, dueTime, onChange}) {
    const t = useTranslate();
    const locale = useSelector(getLocaleFromState);
    const dateKeys = useSelector(getDueDateShortcuts);
    const calendar = useSelector(getBusinessCalendar);

    // Empty slots have no button, and a time set twice gets one button.
    const times = [...new Set(useSelector(getDueTimeShortcuts).filter(Boolean))];

    const now = new Date();
    const dates = computeDueDateShortcuts(now, calendar);

    // The buttons after "next weekend" are behind the "More" button. They start open when the
    // current due date is one of them.
    const {shown, more} = splitDueDateShortcuts(dateKeys);
    const [expanded, setExpanded] = useState(() => more.some((key) => dates[key] && dates[key] === dueDate));
    const visibleKeys = expanded ? [...shown, ...more] : shown;

    return (
        <div className='todo-meta-fields__shortcut-groups'>
            {dateKeys.length > 0 && (
                <div
                    className='todo-meta-fields__shortcuts'
                    role='group'
                    aria-label={t('todo.form.due_date_shortcuts')}
                >
                    {visibleKeys.map((key) => {
                        const date = dates[key];
                        const dateText = formatShortcutDate(locale, date, now);
                        return (
                            <ShortcutButton
                                key={key}
                                label={t(`todo.form.due_date_shortcut.${key}`)}
                                title={dateText || t('todo.form.due_date_shortcut_none')}
                                active={Boolean(date) && dueDate === date}
                                disabled={!isShortcutAvailable(date, now)}
                                onClick={() => onChange({dueDate: date})}
                            />
                        );
                    })}
                    {more.length > 0 && (
                        <button
                            type='button'
                            className='todo-meta-fields__shortcut todo-meta-fields__shortcut--more'
                            aria-expanded={expanded}
                            onClick={() => setExpanded(!expanded)}
                        >
                            {expanded ? t('todo.form.due_date_shortcut_less') : t('todo.form.due_date_shortcut_more')}
                        </button>
                    )}
                </div>
            )}
            <div
                className='todo-meta-fields__shortcuts'
                role='group'
                aria-label={t('todo.form.due_time_shortcuts')}
            >
                {times.map((time) => (
                    <ShortcutButton
                        key={time}
                        label={time}
                        active={Boolean(dueDate) && dueTime === time}
                        disabled={!dueDate}
                        onClick={() => onChange({dueTime: time})}
                    />
                ))}
                <ShortcutButton
                    label={t('todo.form.due_time_none')}
                    active={Boolean(dueDate) && !dueTime}
                    disabled={!dueDate}
                    onClick={() => onChange({dueTime: ''})}
                />
            </div>
        </div>
    );
}

DueShortcutButtons.propTypes = {
    dueDate: PropTypes.string.isRequired,
    dueTime: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
};

// ShortcutButton is one button. The button of the current value is shown as pressed. The date a
// date button sets is shown as its tooltip.
function ShortcutButton({label, title, active, disabled, onClick}) {
    let className = 'todo-meta-fields__shortcut';
    if (active) {
        className += ' todo-meta-fields__shortcut--active';
    }
    return (
        <button
            type='button'
            className={className}
            aria-pressed={active}
            title={title}
            disabled={disabled}
            onClick={onClick}
        >
            {label}
        </button>
    );
}

ShortcutButton.propTypes = {
    label: PropTypes.string.isRequired,
    title: PropTypes.string,
    active: PropTypes.bool.isRequired,
    disabled: PropTypes.bool.isRequired,
    onClick: PropTypes.func.isRequired,
};
