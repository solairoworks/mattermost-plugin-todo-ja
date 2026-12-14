import React from 'react';
import PropTypes from 'prop-types';

import {
    makeStyleFromTheme,
    changeOpacity,
} from 'mattermost-redux/utils/theme_utils';

import AcceptButton from '../buttons/accept';
import RemoveButton from '../buttons/remove';
import PostPermalink from '../todo_item/post_permalink';
import {withI18n} from '../../i18n';

const PostUtils = window.PostUtils;

class PostTypeTodo extends React.PureComponent {
    static propTypes = {
        post: PropTypes.object.isRequired,
        theme: PropTypes.object.isRequired,
        siteURL: PropTypes.string.isRequired,
        inIssues: PropTypes.array.isRequired,
        t: PropTypes.func.isRequired,
        actions: PropTypes.shape({
            accept: PropTypes.func.isRequired,
            remove: PropTypes.func.isRequired,
        }).isRequired,
    };

    render() {
        const {post, theme, siteURL, inIssues, t} = this.props;
        const style = getStyle(theme);
        const props = post.props || {};
        const issueId = props.issueId;

        const isIssueInInbox = Array.isArray(inIssues) && inIssues.some((issue) => issue.id === issueId);

        const htmlFormattedMessage = PostUtils.formatText(props.message || '', {
            siteURL,
        });
        const message = PostUtils.messageHtmlToComponent(htmlFormattedMessage);

        const htmlFormattedTodo = PostUtils.formatText(props.todo || '', {
            siteURL,
        });
        const todo = PostUtils.messageHtmlToComponent(htmlFormattedTodo);

        return (
            <div>
                <div style={style.pretext}>
                    {t('todo.custom_post.pretext')}
                </div>
                <div style={style.attachment}>
                    <div style={style.content}>
                        <div style={style.message}>
                            {message}
                        </div>
                        {props.todo && (
                            <div style={style.todo}>
                                {todo}
                            </div>
                        )}
                        {props.postPermalink && (
                            <div style={style.permalink}>
                                <PostPermalink postPermalink={props.postPermalink}/>
                            </div>
                        )}
                        {isIssueInInbox && (
                            <div style={style.buttons}>
                                <AcceptButton
                                    issueId={issueId}
                                    accept={this.props.actions.accept}
                                />
                                <RemoveButton
                                    issueId={issueId}
                                    remove={this.props.actions.remove}
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }
}

const getStyle = makeStyleFromTheme((theme) => {
    return {
        pretext: {
            color: changeOpacity(theme.centerChannelColor, 0.64),
            fontSize: '12px',
            marginBottom: '4px',
        },
        attachment: {
            borderLeft: `4px solid ${changeOpacity(theme.buttonBg, 0.56)}`,
            paddingLeft: '12px',
            paddingTop: '2px',
            paddingBottom: '2px',
            marginTop: '4px',
        },
        content: {
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
        },
        message: {
            fontWeight: 600,
        },
        todo: {
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
            color: changeOpacity(theme.centerChannelColor, 0.84),
        },
        permalink: {
            marginTop: '2px',
        },
        buttons: {
            display: 'flex',
            gap: '8px',
            marginTop: '8px',
        },
    };
});

export default withI18n(PostTypeTodo);
