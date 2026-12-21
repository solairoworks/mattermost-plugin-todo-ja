// Added in this fork: a user's profile picture and name ("あなた" for oneself). The name follows the
// viewer's "Teammate Name Display" setting.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getCurrentUser, getUsersByUsername} from 'mattermost-redux/selectors/entities/users';

import {useTranslate} from '../../i18n';
import {getProfilePicture} from '../../utils';
import {useDisplayNames} from '../../user_display';

import './task_view.scss';

export default function UserChip({username}) {
    const t = useTranslate();
    const displayName = useDisplayNames([username]);
    const usersByUsername = useSelector(getUsersByUsername) || {};
    const currentUser = useSelector(getCurrentUser);

    const isSelf = Boolean(currentUser) && currentUser.username === username;
    const user = isSelf ? currentUser : usersByUsername[username];
    const name = isSelf ? t('todo.item.you') : displayName(username);
    const picture = getProfilePicture(user);

    return (
        <span className='todo-user-chip'>
            {picture ? (
                <img
                    className='todo-user-chip__picture'
                    src={picture}
                    alt=''
                />
            ) : (
                <span
                    className='todo-user-chip__picture todo-user-chip__picture--blank'
                    aria-hidden='true'
                >
                    {name.charAt(0)}
                </span>
            )}
            <span>{name}</span>
        </span>
    );
}

UserChip.propTypes = {
    username: PropTypes.string.isRequired,
};
