import React from 'react';

import {useTranslate} from '../../i18n';

type PostPermalinkProps = {
    postPermalink: string;
}

const PostPermalink = ({postPermalink}: PostPermalinkProps) => {
    const t = useTranslate();

    return (
        <a
            className='theme markdown_link'
            href={postPermalink}
            rel='noreferrer'
            data-link={postPermalink}
        >
            <span data-link={postPermalink}>
                {t('todo.common.permalink')}
            </span>
        </a>
    );
};

export default PostPermalink;