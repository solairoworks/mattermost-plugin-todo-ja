// Added in this fork: System Console settings rendered with the plugin's own i18n.
// plugin.json cannot localize display_name / help_text, so these components replace the
// default rendering while the plugin is enabled. When the plugin is disabled, Mattermost
// falls back to the bilingual text in plugin.json.

import React, {useCallback} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';

import DueColorSettings from './due_color_settings';
import DueTimeShortcutSettings from './due_time_shortcut_settings';
import DueDateShortcutSettings from './due_date_shortcut_settings';
import BusinessCalendarSettings from './business_calendar_settings';
import RankSettings from './rank_settings';
import SettingLayout from './setting_layout';
import {LANGUAGE_OPTIONS, numberInputText, parseNumberInput, toBool, toLanguage} from './setting_values';

const settingPropTypes = {
    id: PropTypes.string.isRequired,
    value: PropTypes.any,
    disabled: PropTypes.bool,
    setByEnv: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
};

function makeBoolSetting(labelKey, helpKey) {
    function BoolSetting({id, value, disabled, setByEnv, onChange}) {
        const t = useTranslate();
        const checked = toBool(value);
        const isDisabled = Boolean(disabled || setByEnv);
        const handleChange = useCallback((e) => onChange(id, e.target.value === 'true'), [id, onChange]);
        const radioClass = 'todo-admin-setting__radio' + (isDisabled ? ' todo-admin-setting__radio--disabled' : '');

        return (
            <SettingLayout
                id={id}
                label={t(labelKey)}
                helpText={t(helpKey)}
                setByEnv={setByEnv}
                asFieldset={true}
            >
                <label className={radioClass}>
                    <input
                        type='radio'
                        name={id}
                        value='true'
                        checked={checked}
                        disabled={isDisabled}
                        onChange={handleChange}
                    />
                    <span>{t('todo.admin.bool.true')}</span>
                </label>
                <label className={radioClass}>
                    <input
                        type='radio'
                        name={id}
                        value='false'
                        checked={!checked}
                        disabled={isDisabled}
                        onChange={handleChange}
                    />
                    <span>{t('todo.admin.bool.false')}</span>
                </label>
            </SettingLayout>
        );
    }
    BoolSetting.propTypes = settingPropTypes;
    return BoolSetting;
}

export const HideTeamSidebarSetting = makeBoolSetting(
    'todo.admin.hide_team_sidebar.label',
    'todo.admin.hide_team_sidebar.help',
);

export const RequireHelpCommentSetting = makeBoolSetting(
    'todo.admin.require_help_comment.label',
    'todo.admin.require_help_comment.help',
);

export const RequireDeclineReasonSetting = makeBoolSetting(
    'todo.admin.require_decline_reason.label',
    'todo.admin.require_decline_reason.help',
);

export function DefaultLanguageSetting({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const handleChange = useCallback((e) => onChange(id, e.target.value), [id, onChange]);

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.default_language.label')}
            helpText={t('todo.admin.default_language.help')}
            setByEnv={setByEnv}
        >
            <select
                id={id}
                className='form-control'
                value={toLanguage(value)}
                disabled={Boolean(disabled || setByEnv)}
                onChange={handleChange}
            >
                {LANGUAGE_OPTIONS.map((lang) => (
                    <option
                        key={lang}
                        value={lang}
                    >
                        {t(`todo.admin.default_language.option.${lang}`)}
                    </option>
                ))}
            </select>
        </SettingLayout>
    );
}
DefaultLanguageSetting.propTypes = settingPropTypes;

export function HistoryRetentionDaysSetting({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const handleChange = useCallback((e) => onChange(id, parseNumberInput(e.target.value)), [id, onChange]);

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.history_retention_days.label')}
            helpText={t('todo.admin.history_retention_days.help')}
            setByEnv={setByEnv}
        >
            <input
                id={id}
                type='number'
                className='form-control'
                min={0}
                max={3650}
                placeholder='30'
                value={numberInputText(value)}
                disabled={Boolean(disabled || setByEnv)}
                onChange={handleChange}
            />
        </SettingLayout>
    );
}
HistoryRetentionDaysSetting.propTypes = settingPropTypes;

// Keys must match settings_schema.settings[].key in plugin.json.
export const ADMIN_CONSOLE_SETTINGS = {
    hide_team_sidebar: HideTeamSidebarSetting,
    default_language: DefaultLanguageSetting,
    history_retention_days: HistoryRetentionDaysSetting,
    require_help_comment: RequireHelpCommentSetting,
    require_decline_reason: RequireDeclineReasonSetting,
    rank_settings: RankSettings,
    due_color_settings: DueColorSettings,
    due_date_shortcuts: DueDateShortcutSettings,
    due_time_shortcuts: DueTimeShortcutSettings,
    business_calendar: BusinessCalendarSettings,
};
