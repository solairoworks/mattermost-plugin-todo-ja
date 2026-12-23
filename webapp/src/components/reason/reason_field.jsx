// Added in this fork: the input of the comment of a help request or of the reason for declining a
// request. Used by the popup of the task list and by the request card of the bot.

import React, {useState} from 'react';
import PropTypes from 'prop-types';

import {changeOpacity, makeStyleFromTheme} from 'mattermost-redux/utils/theme_utils';

import {FORM_KEY_ACTION, getFormKeyAction, getSubmitKeyLabel} from '../../form_keys';
import {useTranslate} from '../../i18n';
import {MAX_REASON_LENGTH, REASON_DECLINE, REASON_HELP, getReasonError, getReasonLength} from '../../reason';

const TEXTS = {
    [REASON_HELP]: {
        optional: 'todo.reason.help.label_optional',
        required: 'todo.reason.help.label_required',
        placeholder: 'todo.reason.help.placeholder',
        missing: 'todo.reason.help.missing',
    },
    [REASON_DECLINE]: {
        optional: 'todo.reason.decline.label_optional',
        required: 'todo.reason.decline.label_required',
        placeholder: 'todo.reason.decline.placeholder',
        missing: 'todo.reason.decline.missing',
    },
};

// Several inputs can be open at once (request cards and the popup), so each needs its own ID.
let lastFieldNumber = 0;
const nextFieldId = () => {
    lastFieldNumber += 1;
    return `todo-reason-${lastFieldNumber}`;
};

export default function ReasonField({kind, value, onChange, required, historyEnabled, onSubmit, onCancel, theme}) {
    const t = useTranslate();
    const [focused, setFocused] = useState(false);
    const texts = TEXTS[kind];
    const error = getReasonError(value, required);
    const style = getStyle(theme);
    const [id] = useState(nextFieldId);

    // Enter inserts a new line; Ctrl/Cmd+Enter sends, like in the task form.
    const handleKeyDown = (e) => {
        const action = getFormKeyAction(e);
        if (action === FORM_KEY_ACTION.CANCEL) {
            e.stopPropagation();
            onCancel();
        } else if (action === FORM_KEY_ACTION.SUBMIT) {
            e.preventDefault();
            onSubmit();
        }
    };

    let errorText = '';
    if (error === 'missing') {
        errorText = t(texts.missing);
    } else if (error === 'too_long') {
        errorText = t('todo.reason.too_long', {max: MAX_REASON_LENGTH});
    }

    let note = '';
    if (kind === REASON_DECLINE) {
        note = t(historyEnabled ? 'todo.reason.decline.note' : 'todo.reason.decline.note_no_history');
    }

    return (
        <div style={style.field}>
            <label
                style={style.label}
                htmlFor={id}
            >
                {t(required ? texts.required : texts.optional)}
            </label>
            <textarea
                id={id}
                className={`form-control todo-reason-input todo-reason-input--${kind}`}
                style={errorText ? {...style.input, ...style.invalid} : style.input}
                rows={3}
                autoFocus={true}
                placeholder={t(texts.placeholder)}
                value={value}
                aria-invalid={Boolean(errorText)}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
            />
            {/* One line for the error or the key hint: the buttons below must not move when the input loses focus. */}
            <div style={style.under}>
                {errorText ? (
                    <span style={style.error}>{errorText}</span>
                ) : (
                    <span
                        className='todoplugin-key-hint'
                        style={{...style.muted, visibility: focused ? 'visible' : 'hidden'}}
                    >
                        {t('todo.reason.key_hint', {key: getSubmitKeyLabel()})}
                    </span>
                )}
                <span style={style.counter}>{`${getReasonLength(value)} / ${MAX_REASON_LENGTH}`}</span>
            </div>
            {note && <div style={style.muted}>{note}</div>}
        </div>
    );
}

ReasonField.propTypes = {
    kind: PropTypes.oneOf([REASON_HELP, REASON_DECLINE]).isRequired,
    value: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
    required: PropTypes.bool,
    historyEnabled: PropTypes.bool,
    onSubmit: PropTypes.func.isRequired,
    onCancel: PropTypes.func.isRequired,
    theme: PropTypes.object.isRequired,
};

const getStyle = makeStyleFromTheme((theme) => {
    const errorColor = theme.errorTextColor || '#d24b4e';
    return {
        field: {
            marginTop: 12,
        },
        label: {
            display: 'block',
            marginBottom: 4,
            fontSize: 13,
            fontWeight: 600,
            color: theme.centerChannelColor,
        },
        input: {
            width: '100%',
            resize: 'vertical',
            color: theme.centerChannelColor,
            backgroundColor: theme.centerChannelBg,
        },
        invalid: {
            borderColor: errorColor,
        },
        under: {
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            marginTop: 2,
            fontSize: 12,
        },
        error: {
            color: errorColor,
        },
        counter: {
            marginLeft: 'auto',
            flexShrink: 0,
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
        muted: {
            fontSize: 12,
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
    };
});
