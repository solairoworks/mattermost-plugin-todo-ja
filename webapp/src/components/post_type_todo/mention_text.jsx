// Added in this fork: replaces "@username" in a plain text with the name
// chosen by the viewer's "Teammate Name Display" setting.

import React from 'react';
import PropTypes from 'prop-types';

import {splitMentions, useDisplayNames} from '../../user_display';

export default function MentionText({text}) {
    const parts = splitMentions(text);
    const usernames = parts.filter((part) => typeof part !== 'string').map((part) => part.username);
    const displayName = useDisplayNames(usernames);
    const occurrences = {};

    return (
        <React.Fragment>
            {parts.map((part) => {
                if (typeof part === 'string') {
                    return part;
                }
                occurrences[part.username] = (occurrences[part.username] || 0) + 1;
                return (
                    <span
                        key={`${part.username}-${occurrences[part.username]}`}
                        title={`@${part.username}`}
                    >
                        {`@${displayName(part.username)}`}
                    </span>
                );
            })}
        </React.Fragment>
    );
}

MentionText.propTypes = {
    text: PropTypes.string,
};
