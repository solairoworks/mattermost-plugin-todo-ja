// Added in this fork: shows a user's name according to the viewer's
// "Teammate Name Display" setting.

import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getTeammateNameDisplaySetting} from 'mattermost-redux/selectors/entities/preferences';

import {formatUserDisplayName} from '../../user_display';

export function useUserDisplayName(user) {
    const teammateNameDisplay = useSelector(getTeammateNameDisplaySetting);
    return formatUserDisplayName(user, teammateNameDisplay, (user && user.username) || '');
}

export default function UserDisplayName({user}) {
    return useUserDisplayName(user);
}

UserDisplayName.propTypes = {
    user: PropTypes.object,
};
