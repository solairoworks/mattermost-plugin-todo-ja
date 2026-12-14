import React from 'react';
import PropTypes from 'prop-types';

import {
    makeStyleFromTheme,
    changeOpacity,
} from 'mattermost-redux/utils/theme_utils';

import Button from '../../widget/buttons/button';
import CompassIcon from '../icons/compassIcons';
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

    constructor(props) {
        super(props);

        this.state = {
            submitting: false,
            respondedAction: null, // 'accepted' | 'declined' | null
        };
    }

    handleAccept = async (issueId) => {
        if (this.state.submitting || this.state.respondedAction) {
            return;
        }
        this.setState({submitting: true});
        try {
            await this.props.actions.accept(issueId);
            this.setState({submitting: false, respondedAction: 'accepted'});
        } catch (e) {
            this.setState({submitting: false});
        }
    };

    handleDecline = async (issueId) => {
        if (this.state.submitting || this.state.respondedAction) {
            return;
        }
        this.setState({submitting: true});
        try {
            await this.props.actions.remove(issueId);
            this.setState({submitting: false, respondedAction: 'declined'});
        } catch (e) {
            this.setState({submitting: false});
        }
    };

    render() {
        const {post, theme, siteURL, inIssues, t} = this.props;
        const style = getStyle(theme);
        const props = post.props || {};
        const issueId = props.issueId;

        const matchedInInbox = Array.isArray(inIssues) && inIssues.some((issue) => issue.id === issueId);
        const isIncomingRequest = Boolean(issueId) && (matchedInInbox || (typeof props.message === 'string' && props.message.includes('から新しいタスク')));

        const responseStatus = this.state.respondedAction || props.respondedStatus || null;
        const canRespond = isIncomingRequest && !responseStatus;

        const rawMessage = typeof props.message === 'string' ? props.message.replace(/\s*%![a-zA-Z]+\([^)]*\)/g, '') : '';
        const htmlFormattedMessage = PostUtils.formatText(rawMessage, {
            siteURL,
        });
        const message = PostUtils.messageHtmlToComponent(htmlFormattedMessage);

        const htmlFormattedTodo = PostUtils.formatText(props.todo || '', {
            siteURL,
        });
        const todo = PostUtils.messageHtmlToComponent(htmlFormattedTodo);

        const hasDescription = typeof props.description === 'string' && props.description.trim().length > 0;
        const htmlFormattedDescription = hasDescription ? PostUtils.formatText(props.description, {
            siteURL,
        }) : '';
        const description = hasDescription ? PostUtils.messageHtmlToComponent(htmlFormattedDescription) : null;

        const rawDescriptionLabel = t('todo.common.description');
        const descriptionLabel = (!rawDescriptionLabel || rawDescriptionLabel === 'todo.common.description') ?
            (t('todo.form.description_placeholder') || 'Description') :
            rawDescriptionLabel;

        return (
            <div style={style.wrapper}>
                <div style={style.pretext}>
                    {t('todo.custom_post.pretext')}
                </div>
                <div style={style.attachment}>
                    <div style={style.content}>
                        <div style={style.heading}>
                            {message}
                        </div>
                        {props.todo && (
                            <div style={style.todoTitle}>
                                {todo}
                            </div>
                        )}
                        {hasDescription && (
                            <div style={style.descriptionBox}>
                                <div style={style.descriptionLabel}>
                                    {descriptionLabel}
                                </div>
                                <div style={style.descriptionText}>
                                    {description}
                                </div>
                            </div>
                        )}
                        {props.postPermalink && (
                            <div style={style.permalink}>
                                <PostPermalink postPermalink={props.postPermalink}/>
                            </div>
                        )}
                        {canRespond && (
                            <div style={style.buttons}>
                                <Button
                                    emphasis='primary'
                                    size='xsmall'
                                    icon={<CompassIcon icon='check'/>}
                                    disabled={this.state.submitting}
                                    onClick={() => this.handleAccept(issueId)}
                                >
                                    {t('todo.button.accept')}
                                </Button>
                                <Button
                                    emphasis='tertiary'
                                    size='xsmall'
                                    icon={<CompassIcon icon='close'/>}
                                    disabled={this.state.submitting}
                                    onClick={() => this.handleDecline(issueId)}
                                >
                                    {t('todo.button.wont_do')}
                                </Button>
                            </div>
                        )}
                        {responseStatus && (
                            <div style={style.responseStatus}>
                                {responseStatus === 'accepted' ?
                                    '回答済み：自分のリストに追加しました' :
                                    '回答済み：お断りしました'}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }
}

const getStyle = makeStyleFromTheme((theme) => {
    const accentColor = theme.buttonBg || theme.linkColor || '#2389d7';

    return {
        wrapper: {
            marginTop: '2px',
            marginBottom: '2px',
        },
        pretext: {
            color: changeOpacity(theme.centerChannelColor, 0.64),
            fontSize: '12px',
            lineHeight: '16px',
            marginBottom: '4px',
        },
        attachment: {
            borderLeft: `4px solid ${accentColor}`,
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.03),
            borderRadius: '0 4px 4px 0',
            padding: '8px 12px',
            marginTop: '2px',
        },
        content: {
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
        },
        heading: {
            fontWeight: 700,
            fontSize: '14px',
            lineHeight: '20px',
            color: theme.centerChannelColor,
        },
        todoTitle: {
            fontWeight: 600,
            fontSize: '14px',
            lineHeight: '20px',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
            color: changeOpacity(theme.centerChannelColor, 0.92),
        },
        descriptionBox: {
            marginTop: '2px',
            padding: '6px 10px',
            borderRadius: '4px',
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.04),
            borderLeft: `2px solid ${changeOpacity(theme.centerChannelColor, 0.24)}`,
        },
        descriptionLabel: {
            fontSize: '11px',
            fontWeight: 600,
            lineHeight: '14px',
            color: changeOpacity(theme.centerChannelColor, 0.64),
            marginBottom: '2px',
        },
        descriptionText: {
            fontSize: '13px',
            lineHeight: '18px',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
            color: changeOpacity(theme.centerChannelColor, 0.86),
        },
        permalink: {
            marginTop: '2px',
            fontSize: '13px',
        },
        buttons: {
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            marginTop: '6px',
        },
        responseStatus: {
            marginTop: '6px',
            fontSize: '12px',
            fontWeight: 600,
            color: changeOpacity(theme.centerChannelColor, 0.72),
        },
    };
});

export default withI18n(PostTypeTodo);
