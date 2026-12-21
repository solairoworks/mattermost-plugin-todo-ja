// Added in this fork: the System Console setting that chooses which due date shortcut buttons are
// shown under the due date input of the task form.

import React, {useCallback} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {DUE_DATE_SHORTCUTS} from '../../due_shortcuts';

import SettingLayout from './setting_layout';
import {parseDueDateShortcuts, serializeDueDateShortcuts, toggleDueDateShortcut} from './setting_values';

export default function DueDateShortcutSettings({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const enabled = parseDueDateShortcuts(value);
    const isDisabled = Boolean(disabled || setByEnv);

    const update = useCallback((next) => onChange(id, serializeDueDateShortcuts(next)), [id, onChange]);

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.due_date_shortcuts.label')}
            helpText={t('todo.admin.due_date_shortcuts.help')}
            setByEnv={setByEnv}
            asFieldset={true}
        >
            <div className='todo-admin-date-shortcuts'>
                {DUE_DATE_SHORTCUTS.map((key) => (
                    <label
                        key={key}
                        className='todo-admin-date-shortcuts__item'
                    >
                        <input
                            type='checkbox'
                            checked={enabled.includes(key)}
                            disabled={isDisabled}
                            onChange={(e) => update(toggleDueDateShortcut(enabled, key, e.target.checked))}
                        />
                        <span>{t(`todo.form.due_date_shortcut.${key}`)}</span>
                        <span className='todo-admin-date-shortcuts__desc'>{t(`todo.admin.due_date_shortcuts.desc.${key}`)}</span>
                    </label>
                ))}
            </div>
            <div className='todo-admin-date-shortcuts__actions'>
                <button
                    type='button'
                    className='btn btn-link'
                    disabled={isDisabled || enabled.length === DUE_DATE_SHORTCUTS.length}
                    onClick={() => update(DUE_DATE_SHORTCUTS)}
                >
                    {t('todo.admin.due_date_shortcuts.select_all')}
                </button>
                <button
                    type='button'
                    className='btn btn-link'
                    disabled={isDisabled || enabled.length === 0}
                    onClick={() => update([])}
                >
                    {t('todo.admin.due_date_shortcuts.select_none')}
                </button>
            </div>
        </SettingLayout>
    );
}

DueDateShortcutSettings.propTypes = {
    id: PropTypes.string.isRequired,
    value: PropTypes.any,
    disabled: PropTypes.bool,
    setByEnv: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
};
