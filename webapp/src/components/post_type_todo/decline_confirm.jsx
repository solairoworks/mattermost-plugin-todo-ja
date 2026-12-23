// Added in this fork: the box of a request card that asks for the reason before declining.

import React, {useState} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {REASON_DECLINE, getReasonError} from '../../reason';
import ReasonField from '../reason/reason_field';

export default function DeclineConfirm({required, historyEnabled, submitting, onConfirm, onCancel, style, theme}) {
    const t = useTranslate();
    const [reason, setReason] = useState('');
    const blocked = submitting || Boolean(getReasonError(reason, required));

    const confirm = () => {
        if (!blocked) {
            onConfirm(reason);
        }
    };

    // A click in the box must not reach the post: Mattermost would open the thread and move the
    // cursor to the reply box, so the reason would be typed (and sent) there.
    return (
        <div
            style={style.confirmBox}
            onClick={(e) => e.stopPropagation()}
        >
            <div style={style.confirmMessage}>
                {t('todo.confirm.decline.message')}
            </div>
            <ReasonField
                kind={REASON_DECLINE}
                value={reason}
                onChange={setReason}
                required={required}
                historyEnabled={historyEnabled}
                onSubmit={confirm}
                onCancel={onCancel}
                theme={theme}
            />
            <div style={style.buttonRow}>
                <button
                    type='button'
                    className='btn btn-danger btn-sm'
                    style={style.acceptButton}
                    disabled={blocked}
                    onClick={confirm}
                >
                    {t('todo.confirm.decline.confirm')}
                </button>
                <button
                    type='button'
                    className='btn btn-tertiary btn-sm'
                    style={style.declineButton}
                    disabled={submitting}
                    onClick={onCancel}
                >
                    {t('todo.common.cancel')}
                </button>
            </div>
        </div>
    );
}

DeclineConfirm.propTypes = {
    required: PropTypes.bool,
    historyEnabled: PropTypes.bool,
    submitting: PropTypes.bool,
    onConfirm: PropTypes.func.isRequired,
    onCancel: PropTypes.func.isRequired,
    style: PropTypes.object.isRequired,
    theme: PropTypes.object.isRequired,
};
