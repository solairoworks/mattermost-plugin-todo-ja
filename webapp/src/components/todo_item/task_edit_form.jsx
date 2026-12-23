// The form that replaces a task row while the task is being edited (title, description, due date
// and rank). Moved out of todo_item.jsx so that the row stays readable.

import React, {useRef, useState} from 'react';
import PropTypes from 'prop-types';

import {changeOpacity, makeStyleFromTheme} from 'mattermost-redux/utils/theme_utils';
import TextareaAutosize from 'react-textarea-autosize';

import {useTranslate} from '../../i18n';
import {FORM_KEY_ACTION, getFormKeyAction, getSubmitKeyLabel, hasTitle} from '../../form_keys';
import Button from '../../widget/buttons/button';
import TaskMetaFields from '../task_meta/task_meta_fields';

export default function TaskEditForm({theme, message, setMessage, description, setDescription, meta, setMeta, initialMeta, onSave, onCancel}) {
    const t = useTranslate();
    const style = getStyle(theme);
    const titleRef = useRef(null);
    const [focusedField, setFocusedField] = useState('');
    const [hintField, setHintField] = useState('title');

    const onKeyDown = (e) => {
        const action = getFormKeyAction(e);
        if (action === FORM_KEY_ACTION.CANCEL) {
            onCancel();
            return;
        }
        if (action !== FORM_KEY_ACTION.SUBMIT) {
            return;
        }

        e.preventDefault();
        if (hasTitle(message)) {
            onSave();
        } else if (titleRef.current) {
            titleRef.current.focus();
        }
    };

    const handleFocus = (field) => {
        setFocusedField(field);
        setHintField(field);
    };

    const handleBlur = (field) => {
        setFocusedField((current) => (current === field ? '' : current));
    };

    return (
        <div className='todo-card__edit'>
            <TextareaAutosize
                ref={titleRef}
                style={style.textareaResizeMessage}
                placeholder={t('todo.form.title_placeholder')}
                value={message}
                autoFocus={true}
                onKeyDown={(e) => onKeyDown(e)}
                onChange={(e) => setMessage(e.target.value)}
                onFocus={() => handleFocus('title')}
                onBlur={() => handleBlur('title')}
            />
            <TextareaAutosize
                style={style.textareaResizeDescription}
                placeholder={t('todo.form.description_placeholder')}
                value={description}
                onKeyDown={(e) => onKeyDown(e)}
                onChange={(e) => setDescription(e.target.value)}
                onFocus={() => handleFocus('description')}
                onBlur={() => handleBlur('description')}
            />
            {/* Hidden rather than removed: the buttons below must not move when a field loses focus, or the click on them misses. */}
            <div
                className='todoplugin-key-hint'
                style={{...style.keyHint, visibility: focusedField ? 'visible' : 'hidden'}}
            >
                {t(hintField === 'title' ? 'todo.form.title_hint' : 'todo.form.description_hint', {key: getSubmitKeyLabel()})}
            </div>
            <TaskMetaFields
                value={meta}
                initial={initialMeta}
                onChange={setMeta}
            />
            <div
                className='todoplugin-button-container'
                style={style.buttons}
            >
                <Button
                    emphasis='tertiary'
                    size='small'
                    onClick={onCancel}
                >
                    {t('todo.common.cancel')}
                </Button>
                <Button
                    emphasis='primary'
                    size='small'
                    onClick={onSave}
                    disabled={!hasTitle(message)}
                >
                    {t('todo.common.save')}
                </Button>
            </div>
        </div>
    );
}

TaskEditForm.propTypes = {
    theme: PropTypes.object.isRequired,
    message: PropTypes.string,
    setMessage: PropTypes.func.isRequired,
    description: PropTypes.string,
    setDescription: PropTypes.func.isRequired,
    meta: PropTypes.object.isRequired,
    setMeta: PropTypes.func.isRequired,
    initialMeta: PropTypes.object.isRequired,
    onSave: PropTypes.func.isRequired,
    onCancel: PropTypes.func.isRequired,
};

const getStyle = makeStyleFromTheme((theme) => {
    return {
        keyHint: {
            marginTop: 4,
            fontSize: 11,
            color: changeOpacity(theme.centerChannelColor, 0.56),
        },
        buttons: {
            padding: '10px 0',
        },
        textareaResizeMessage: {
            border: 0,
            padding: 0,
            fontSize: 14,
            width: '100%',
            backgroundColor: 'transparent',
            resize: 'none',
            boxShadow: 'none',
        },
        textareaResizeDescription: {
            fontSize: 12,
            color: changeOpacity(theme.centerChannelColor, 0.72),
            marginTop: 1,
            border: 0,
            padding: 0,
            width: '100%',
            backgroundColor: 'transparent',
            resize: 'none',
            boxShadow: 'none',
        },
    };
});
