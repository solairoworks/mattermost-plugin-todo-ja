import React from 'react';

import {useTranslate} from '../../i18n';
import {openInternalLink} from '../../utils';

type PostPermalinkProps = {
    postPermalink: string;
}

// The link opens the original message in the center channel without reloading the page.
const PostPermalink = ({postPermalink}: PostPermalinkProps) => {
    const t = useTranslate();

    return (
        <a
            className='theme markdown_link'
            href={postPermalink}
            rel='noreferrer'
            data-link={postPermalink}
            onClick={(e) => openInternalLink(e, postPermalink)}
        >
            <span data-link={postPermalink}>
                {t('todo.common.permalink')}
            </span>
        </a>
    );
};

export default PostPermalink;
