// Added in this fork: inputs for the due date, due time and rank of a task. A past due date is
// allowed, but a warning is shown.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {useTranslate} from '../../i18n';
import {getEnabledRanks} from '../../selectors';
import {isPastDue, rankOptions} from '../../task_meta';

import DueShortcutButtons from './due_shortcut_buttons';

import './task_meta.scss';

// value and initial are {dueDate, dueTime, rank}. The warning is not shown while the due date and
// time are the same as initial, so that editing the title of an overdue task does not warn.
export default function TaskMetaFields({value, initial, onChange}) {
    const t = useTranslate();
    const enabledRanks = useSelector(getEnabledRanks);

    const options = rankOptions(enabledRanks, value.rank);
    const initialMeta = initial || {dueDate: '', dueTime: ''};
    const dueChanged = value.dueDate !== initialMeta.dueDate || value.dueTime !== initialMeta.dueTime;
    const showWarning = dueChanged && isPastDue(value.dueDate, value.dueTime);

    const update = (changes) => onChange({...value, ...changes});

    return (
        <div className='todo-meta-fields'>
            <div className='todo-meta-fields__row'>
                {options.length > 0 && (
                    <label className='todo-meta-fields__field'>
                        <span className='todo-meta-fields__label'>{t('todo.form.rank')}</span>
                        <select
                            className='todo-meta-fields__input'
                            value={value.rank}
                            onChange={(e) => update({rank: e.target.value})}
                        >
                            <option value=''>{t('todo.form.rank_none')}</option>
                            {options.map((option) => (
                                <option
                                    key={option.rank}
                                    value={option.rank}
                                >
                                    {option.retired ? t('todo.form.rank_retired', {rank: option.rank}) : option.rank}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label className='todo-meta-fields__field'>
                    <span className='todo-meta-fields__label'>{t('todo.form.due_date')}</span>
                    <input
                        type='date'
                        className='todo-meta-fields__input'
                        value={value.dueDate}
                        onChange={(e) => update({dueDate: e.target.value, dueTime: e.target.value ? value.dueTime : ''})}
                    />
                </label>
                <label className='todo-meta-fields__field'>
                    <span className='todo-meta-fields__label'>{t('todo.form.due_time')}</span>
                    <input
                        type='time'
                        className='todo-meta-fields__input'
                        value={value.dueTime}
                        disabled={!value.dueDate}
                        onChange={(e) => update({dueTime: e.target.value})}
                    />
                </label>
            </div>
            <DueShortcutButtons
                dueDate={value.dueDate}
                dueTime={value.dueTime}
                onChange={update}
            />
            {(value.dueDate || value.dueTime) && (
                <button
                    type='button'
                    className='todo-meta-fields__clear'
                    onClick={() => update({dueDate: '', dueTime: ''})}
                >
                    {t('todo.form.due_clear')}
                </button>
            )}
            {showWarning && (
                <div
                    className='todo-meta-fields__warning'
                    role='alert'
                >
                    {t('todo.form.due_past_warning')}
                </div>
            )}
        </div>
    );
}

TaskMetaFields.propTypes = {
    value: PropTypes.shape({
        dueDate: PropTypes.string.isRequired,
        dueTime: PropTypes.string.isRequired,
        rank: PropTypes.string.isRequired,
    }).isRequired,
    initial: PropTypes.shape({
        dueDate: PropTypes.string,
        dueTime: PropTypes.string,
    }),
    onChange: PropTypes.func.isRequired,
};

