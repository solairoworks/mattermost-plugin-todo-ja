// Added in this fork: the System Console setting for the due time shortcut buttons shown under
// the due time input of the task form. Three time inputs; an empty one hides its button.

import React, {useCallback} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {DEFAULT_DUE_TIME_SHORTCUTS} from '../../task_meta';

import SettingLayout from './setting_layout';
import {parseDueTimeShortcuts, serializeDueTimeShortcuts, setDueTimeShortcut} from './setting_values';

export default function DueTimeShortcutSettings({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const times = parseDueTimeShortcuts(value);
    const isDisabled = Boolean(disabled || setByEnv);
    const isDefault = times.every((time, i) => time === DEFAULT_DUE_TIME_SHORTCUTS[i]);

    const update = useCallback((next) => onChange(id, serializeDueTimeShortcuts(next)), [id, onChange]);

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.due_time_shortcuts.label')}
            helpText={t('todo.admin.due_time_shortcuts.help')}
            setByEnv={setByEnv}
            asFieldset={true}
        >
            <div className='todo-admin-time-shortcuts'>
                {times.map((time, index) => {
                    const slotName = t('todo.admin.due_time_shortcuts.slot', {number: index + 1});
                    return (
                        <div
                            key={String(index)}
                            className='todo-admin-time-shortcuts__row'
                        >
                            <span className='todo-admin-time-shortcuts__name'>{slotName}</span>
                            <input
                                type='time'
                                className='form-control todo-admin-time-shortcuts__input'
                                aria-label={slotName}
                                value={time}
                                disabled={isDisabled}
                                onChange={(e) => update(setDueTimeShortcut(times, index, e.target.value))}
                            />
                            <button
                                type='button'
                                className='btn btn-link'
                                disabled={isDisabled || !time}
                                onClick={() => update(setDueTimeShortcut(times, index, ''))}
                            >
                                {t('todo.admin.due_time_shortcuts.clear')}
                            </button>
                        </div>
                    );
                })}
            </div>
            <button
                type='button'
                className='btn btn-link todo-admin-time-shortcuts__reset'
                disabled={isDisabled || isDefault}
                onClick={() => update(DEFAULT_DUE_TIME_SHORTCUTS)}
            >
                {t('todo.admin.due_time_shortcuts.reset')}
            </button>
        </SettingLayout>
    );
}

DueTimeShortcutSettings.propTypes = {
    id: PropTypes.string.isRequired,
    value: PropTypes.any,
    disabled: PropTypes.bool,
    setByEnv: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
};
