// Added in this fork: the popup that asks for the comment before requesting help, and for the
// reason before declining a request.

import React, {useState} from 'react';
import PropTypes from 'prop-types';

import {makeStyleFromTheme} from 'mattermost-redux/utils/theme_utils';

import {FORM_KEY_ACTION, getFormKeyAction} from '../../form_keys';
import {useTranslate} from '../../i18n';
import {REASON_HELP, getReasonError} from '../../reason';

import ReasonField from './reason_field';

function ReasonForm({request, helpRequired, declineRequired, historyEnabled, theme, actions}) {
    const t = useTranslate();
    const [reason, setReason] = useState('');
    const [sending, setSending] = useState(false);
    const isHelp = request.kind === REASON_HELP;
    const required = isHelp ? helpRequired : declineRequired;
    const blocked = sending || Boolean(getReasonError(reason, required));
    const style = getStyle(theme);

    const submit = async () => {
        if (blocked) {
            return;
        }
        setSending(true);
        try {
            if (isHelp) {
                await actions.requestHelp(request.issueId, reason);
                actions.openTodoToast({icon: 'help-circle-outline', message: t('todo.toast.help_sent', {user: request.userName})});
            } else {
                await actions.decline(request.issueId, '', reason);
                actions.openTodoToast({icon: 'close-circle-outline', message: t('todo.toast.declined')});
            }
        } catch (error) {
            // The action has shown the error. The popup stays so that the text is not lost.
            setSending(false);
            return;
        }
        actions.close();
    };

    const handleKeyDown = (e) => {
        if (getFormKeyAction(e) === FORM_KEY_ACTION.CANCEL) {
            actions.close();
        }
    };

    return (
        <div
            style={style.backdrop}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
        >
            <div
                style={style.modal}
                role='dialog'
                aria-modal='true'
                aria-labelledby='todo-reason-heading'
            >
                <h1
                    id='todo-reason-heading'
                    style={style.heading}
                >
                    {t(isHelp ? 'todo.confirm.help.title' : 'todo.confirm.decline.title')}
                </h1>
                <div>{isHelp ? t('todo.reason.help.message', {user: request.userName}) : t('todo.confirm.decline.message')}</div>
                <ReasonField
                    kind={request.kind}
                    value={reason}
                    onChange={setReason}
                    required={required}
                    historyEnabled={historyEnabled}
                    onSubmit={submit}
                    onCancel={actions.close}
                    theme={theme}
                />
                <div style={style.buttons}>
                    <button
                        type='button'
                        className='btn btn-tertiary'
                        onClick={actions.close}
                    >
                        {t('todo.common.cancel')}
                    </button>
                    <button
                        type='button'
                        className={isHelp ? 'btn btn-primary' : 'btn btn-danger'}
                        disabled={blocked}
                        onClick={submit}
                    >
                        {t(isHelp ? 'todo.confirm.help.confirm' : 'todo.confirm.decline.confirm')}
                    </button>
                </div>
            </div>
        </div>
    );
}

const formPropTypes = {
    helpRequired: PropTypes.bool,
    declineRequired: PropTypes.bool,
    historyEnabled: PropTypes.bool,
    theme: PropTypes.object.isRequired,
    actions: PropTypes.shape({
        close: PropTypes.func.isRequired,
        decline: PropTypes.func.isRequired,
        requestHelp: PropTypes.func.isRequired,
        openTodoToast: PropTypes.func.isRequired,
    }).isRequired,
};

ReasonForm.propTypes = {
    ...formPropTypes,
    request: PropTypes.shape({
        kind: PropTypes.string.isRequired,
        issueId: PropTypes.string.isRequired,
        userName: PropTypes.string,
    }).isRequired,
};

export default function ReasonModal({request, ...props}) {
    if (!request) {
        return null;
    }

    // The key empties the input when the popup is opened for another task.
    return (
        <ReasonForm
            key={`${request.kind}-${request.issueId}`}
            request={request}
            {...props}
        />
    );
}

ReasonModal.propTypes = {
    ...formPropTypes,
    request: PropTypes.object,
};

const getStyle = makeStyleFromTheme((theme) => {
    return {
        backdrop: {
            position: 'fixed',
            display: 'flex',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.50)',
            zIndex: 2000,
            alignItems: 'center',
            justifyContent: 'center',
        },
        modal: {
            width: 520,
            maxWidth: '100%',
            maxHeight: '100%',
            overflowY: 'auto',
            padding: 24,
            borderRadius: 8,
            color: theme.centerChannelColor,
            backgroundColor: theme.centerChannelBg,
        },
        heading: {
            margin: '0 0 12px 0',
            fontSize: 20,
            fontWeight: 600,
        },
        buttons: {
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            marginTop: 16,
        },
    };
});
