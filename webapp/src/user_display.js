// Added in this fork: shows user names according to the viewer's
// "Teammate Name Display" setting (Settings > Display).

import {useEffect, useMemo} from 'react';
import {useDispatch, useSelector} from 'react-redux';

import {getProfilesByUsernames} from 'mattermost-redux/actions/users';
import {getTeammateNameDisplaySetting} from 'mattermost-redux/selectors/entities/preferences';
import {getUsersByUsername} from 'mattermost-redux/selectors/entities/users';

export const NAME_DISPLAY_USERNAME = 'username';
export const NAME_DISPLAY_NICKNAME_FULLNAME = 'nickname_full_name';
export const NAME_DISPLAY_FULLNAME = 'full_name';

// Matches "@username" in plain text. Mattermost usernames use a-z, 0-9, ".", "-" and "_".
const MENTION_PATTERN = /@([a-z0-9][a-z0-9._-]*[a-z0-9_-]|[a-z0-9])/gi;

const requestedUsernames = new Set();

function getFullName(user) {
    return `${user.first_name || ''} ${user.last_name || ''}`.trim();
}

// formatUserDisplayName returns the name to show for user, following the
// same rules as Mattermost's own displayUsername. When user is unknown,
// fallback (usually the username) is returned as is.
export function formatUserDisplayName(user, teammateNameDisplay, fallback = '') {
    if (!user) {
        return fallback;
    }

    let name = '';
    if (teammateNameDisplay === NAME_DISPLAY_NICKNAME_FULLNAME) {
        name = user.nickname || getFullName(user);
    } else if (teammateNameDisplay === NAME_DISPLAY_FULLNAME) {
        name = getFullName(user);
    }

    if (!name || !name.trim()) {
        name = user.username || fallback;
    }
    return name;
}

// SELF_QUERY is what a user types in the user selector to find themselves.
export const SELF_QUERY = '@me';

// isSelfQuery reports whether the selector input asks for the current user.
export function isSelfQuery(input) {
    return typeof input === 'string' && input.trim().toLowerCase() === SELF_QUERY;
}

// pinUserFirst returns users with currentUser moved to the top. When
// includeIfMissing is true and currentUser is not in users, it is added at the top.
export function pinUserFirst(users, currentUser, includeIfMissing = false) {
    const list = users || [];
    if (!currentUser || !currentUser.id) {
        return list;
    }
    const others = list.filter((user) => user && user.id !== currentUser.id);
    const found = others.length !== list.length;
    if (found || includeIfMissing) {
        return [currentUser, ...others];
    }
    return list;
}

// splitMentions splits text into plain strings and {username} parts for each "@username".
export function splitMentions(text) {
    const parts = [];
    if (!text) {
        return parts;
    }

    let lastIndex = 0;
    let match;
    MENTION_PATTERN.lastIndex = 0;
    while ((match = MENTION_PATTERN.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }
        parts.push({username: match[1]});
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < text.length) {
        parts.push(text.slice(lastIndex));
    }
    return parts;
}

// useDisplayNames returns a function that converts a username into the
// display name for the current user's setting. Profiles that are not
// loaded yet are fetched once; until then the username is returned.
export function useDisplayNames(usernames) {
    const dispatch = useDispatch();
    const teammateNameDisplay = useSelector(getTeammateNameDisplaySetting);
    const usersByUsername = useSelector(getUsersByUsername) || {};

    const key = (usernames || []).filter(Boolean).join(',');

    useEffect(() => {
        if (!key) {
            return;
        }
        const missing = key.split(',').filter((name) => !usersByUsername[name] && !requestedUsernames.has(name));
        if (missing.length === 0) {
            return;
        }
        missing.forEach((name) => requestedUsernames.add(name));
        dispatch(getProfilesByUsernames(missing));
    }, [dispatch, key, usersByUsername]);

    return useMemo(
        () => (username) => formatUserDisplayName(usersByUsername[username], teammateNameDisplay, username || ''),
        [usersByUsername, teammateNameDisplay],
    );
}

export function useDisplayName(username) {
    return useDisplayNames([username])(username);
}
