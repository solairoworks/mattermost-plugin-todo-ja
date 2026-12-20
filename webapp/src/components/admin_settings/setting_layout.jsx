// Added in this fork: the System Console row layout (label on the left, input and help
// text on the right), matching Mattermost's own admin settings.

import React from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';

import './admin_settings.scss';

export default function SettingLayout({id, label, helpText, setByEnv, asFieldset, children}) {
    const t = useTranslate();

    const body = (
        <div className='col-sm-8'>
            {children}
            <div className='help-text'>{helpText}</div>
            {setByEnv ? (
                <div className='alert alert-warning'>{t('todo.admin.set_by_env')}</div>
            ) : null}
        </div>
    );

    if (asFieldset) {
        return (
            <fieldset
                id={id}
                className='form-group'
            >
                <legend className='control-label form-legend col-sm-4'>{label}</legend>
                {body}
            </fieldset>
        );
    }

    return (
        <div className='form-group'>
            <label
                className='control-label col-sm-4'
                htmlFor={id}
            >
                {label}
            </label>
            {body}
        </div>
    );
}

SettingLayout.propTypes = {
    id: PropTypes.string.isRequired,
    label: PropTypes.node.isRequired,
    helpText: PropTypes.node,
    setByEnv: PropTypes.bool,
    asFieldset: PropTypes.bool,
    children: PropTypes.node,
};
