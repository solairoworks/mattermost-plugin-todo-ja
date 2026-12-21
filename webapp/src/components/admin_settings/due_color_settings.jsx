// Added in this fork: the System Console setting for the colors of the due date labels shown in
// the task lists. One row per band (overdue, today, tomorrow, ...): the text color, the background
// color and a sample.

import React, {useCallback} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {DUE_BANDS} from '../../task_dates';

import SettingLayout from './setting_layout';
import {getDueColor, parseDueColorSettings, serializeDueColorSettings, setDueColor} from './setting_values';

export default function DueColorSettings({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const settings = parseDueColorSettings(value);
    const isDisabled = Boolean(disabled || setByEnv);

    const update = useCallback((next) => onChange(id, serializeDueColorSettings(next)), [id, onChange]);

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.due_colors.label')}
            helpText={t('todo.admin.due_colors.help')}
            setByEnv={setByEnv}
            asFieldset={true}
        >
            <table className='todo-admin-due-colors'>
                <thead>
                    <tr>
                        <th>{t('todo.admin.due_colors.band')}</th>
                        <th>{t('todo.admin.due_colors.text_color')}</th>
                        <th>{t('todo.admin.due_colors.background_color')}</th>
                        <th>{t('todo.admin.due_colors.sample')}</th>
                    </tr>
                </thead>
                <tbody>
                    {DUE_BANDS.map((band) => {
                        const bandName = t(`todo.admin.due_colors.band.${band}`);
                        const color = getDueColor(settings, band, 'color');
                        const background = getDueColor(settings, band, 'background');
                        return (
                            <tr key={band}>
                                <td>{bandName}</td>
                                <td>
                                    <input
                                        type='color'
                                        aria-label={t('todo.admin.due_colors.text_color_of', {band: bandName})}
                                        value={color}
                                        disabled={isDisabled}
                                        onChange={(e) => update(setDueColor(settings, band, 'color', e.target.value))}
                                    />
                                </td>
                                <td>
                                    <input
                                        type='color'
                                        aria-label={t('todo.admin.due_colors.background_color_of', {band: bandName})}
                                        value={background}
                                        disabled={isDisabled}
                                        onChange={(e) => update(setDueColor(settings, band, 'background', e.target.value))}
                                    />
                                </td>
                                <td>
                                    <span
                                        className='todo-due-badge'
                                        style={{color, backgroundColor: background}}
                                    >
                                        {t(`todo.admin.due_colors.sample.${band}`)}
                                    </span>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <button
                type='button'
                className='btn btn-link todo-admin-due-colors__reset'
                disabled={isDisabled || Object.keys(settings).length === 0}
                onClick={() => update({})}
            >
                {t('todo.admin.due_colors.reset')}
            </button>
        </SettingLayout>
    );
}

DueColorSettings.propTypes = {
    id: PropTypes.string.isRequired,
    value: PropTypes.any,
    disabled: PropTypes.bool,
    setByEnv: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
};
