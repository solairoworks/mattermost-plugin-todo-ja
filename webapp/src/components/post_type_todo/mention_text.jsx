// Added in this fork: replaces "@username" in a plain text with the name
// chosen by the viewer's "Teammate Name Display" setting.

import React from 'react';
import PropTypes from 'prop-types';

import {splitMentions, useDisplayNames} from '../../user_display';

export default function MentionText({text}) {
    const parts = splitMentions(text);
    const usernames = parts.filter((part) => typeof part !== 'string').map((part) => part.username);
    const displayName = useDisplayNames(usernames);

    return (
        <React.Fragment>
            {parts.map((part, index) => {
                if (typeof part === 'string') {
                    return part;
                }
                return (
                    <span
                        key={index}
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
