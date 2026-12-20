// Added in this fork: the System Console setting for the ranks of tasks. An administrator picks
// the ranks that can be used (SSS to Z) and the text color of each rank.

import React, {useCallback} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {ALL_RANKS} from '../../task_meta';

import SettingLayout from './setting_layout';
import {parseRankSettings, serializeRankSettings, setRankColor, toggleRank} from './setting_values';

const FALLBACK_PICKER_COLOR = '#808080';

export default function RankSettings({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const settings = parseRankSettings(value);
    const isDisabled = Boolean(disabled || setByEnv);

    const update = useCallback((next) => onChange(id, serializeRankSettings(next)), [id, onChange]);

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.rank_settings.label')}
            helpText={t('todo.admin.rank_settings.help')}
            setByEnv={setByEnv}
            asFieldset={true}
        >
            <div className='todo-admin-ranks'>
                {ALL_RANKS.map((rank) => {
                    const enabled = settings.enabled.includes(rank);
                    const color = settings.colors[rank] || '';
                    return (
                        <div
                            key={rank}
                            className='todo-admin-ranks__row'
                        >
                            <label className='todo-admin-ranks__enable'>
                                <input
                                    type='checkbox'
                                    checked={enabled}
                                    disabled={isDisabled}
                                    onChange={(e) => update(toggleRank(settings, rank, e.target.checked))}
                                />
                                <span
                                    className='todo-admin-ranks__preview'
                                    style={color ? {color} : null}
                                >
                                    {rank}
                                </span>
                            </label>
                            <input
                                type='color'
                                className='todo-admin-ranks__color'
                                aria-label={t('todo.admin.rank_settings.color_of', {rank})}
                                value={color || FALLBACK_PICKER_COLOR}
                                disabled={isDisabled}
                                onChange={(e) => update(setRankColor(settings, rank, e.target.value))}
                            />
                            {color ? (
                                <button
                                    type='button'
                                    className='btn btn-link todo-admin-ranks__reset'
                                    disabled={isDisabled}
                                    onClick={() => update(setRankColor(settings, rank, ''))}
                                >
                                    {t('todo.admin.rank_settings.reset_color')}
                                </button>
                            ) : (
                                <span className='todo-admin-ranks__default'>
                                    {t('todo.admin.rank_settings.default_color')}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </SettingLayout>
    );
}

RankSettings.propTypes = {
    id: PropTypes.string.isRequired,
    value: PropTypes.any,
    disabled: PropTypes.bool,
    setByEnv: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
};
