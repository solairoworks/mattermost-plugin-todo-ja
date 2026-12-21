// Added in this fork: the buttons of a declined card that let the requester ask someone else or
// just acknowledge the decline.

import React from 'react';
import PropTypes from 'prop-types';

import {t} from '../../i18n';

export default function FollowUpButtons({style, onReassign, onAck}) {
    return (
        <div style={style.buttonRow}>
            <button
                type='button'
                className='btn btn-primary btn-sm'
                style={style.acceptButton}
                onClick={onReassign}
            >
                {t('todo.post.reassign')}
            </button>
            <button
                type='button'
                className='btn btn-tertiary btn-sm'
                style={style.declineButton}
                onClick={onAck}
            >
                {t('todo.post.ack')}
            </button>
        </div>
    );
}

FollowUpButtons.propTypes = {
    style: PropTypes.object.isRequired,
    onReassign: PropTypes.func.isRequired,
    onAck: PropTypes.func.isRequired,
};
