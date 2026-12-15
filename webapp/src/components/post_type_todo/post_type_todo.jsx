import React from 'react';
import PropTypes from 'prop-types';
import {FormattedMessage} from 'react-intl';

import {makeStyleFromTheme, changeOpacity} from 'mattermost-redux/utils/theme_utils';

export default class PostTypeTodo extends React.PureComponent {
    static propTypes = {
        post: PropTypes.object.isRequired,
        theme: PropTypes.object.isRequired,
        actions: PropTypes.shape({
            accept: PropTypes.func.isRequired,
            remove: PropTypes.func.isRequired,
        }).isRequired,
    };

    constructor(props) {
        super(props);

        const propsData = (props.post && props.post.props) || {};
        this.state = {
            isSubmitting: false,
            respondedStatus: propsData.respondedStatus || '',
        };
    }

    componentDidUpdate(prevProps) {
        const prevStatus = (prevProps.post && prevProps.post.props && prevProps.post.props.respondedStatus) || '';
        const currentStatus = (this.props.post && this.props.post.props && this.props.post.props.respondedStatus) || '';

        if (currentStatus && currentStatus !== prevStatus && currentStatus !== this.state.respondedStatus) {
            this.setState({respondedStatus: currentStatus});
        }
    }

    getRespondedStatus = () => {
        const propsData = (this.props.post && this.props.post.props) || {};
        return propsData.respondedStatus || this.state.respondedStatus || '';
    };

    handleAccept = async () => {
        const {post, actions} = this.props;
        const propsData = (post && post.props) || {};
        const issueID = propsData.issueID;

        if (!issueID || this.state.isSubmitting || this.getRespondedStatus()) {
            return;
        }

        this.setState({isSubmitting: true});
        try {
            await actions.accept(issueID, post.id);
            this.setState({
                isSubmitting: false,
                respondedStatus: 'accepted',
            });
        } catch (error) {
            this.setState({isSubmitting: false});
        }
    };

    handleDecline = async () => {
        const {post, actions} = this.props;
        const propsData = (post && post.props) || {};
        const issueID = propsData.issueID;

        if (!issueID || this.state.isSubmitting || this.getRespondedStatus()) {
            return;
        }

        this.setState({isSubmitting: true});
        try {
            await actions.remove(issueID, post.id);
            this.setState({
                isSubmitting: false,
                respondedStatus: 'declined',
            });
        } catch (error) {
            this.setState({isSubmitting: false});
        }
    };

    render() {
        const {post, theme} = this.props;
        const propsData = (post && post.props) || {};
        const style = getStyle(theme);
        const respondedStatus = this.getRespondedStatus();
        const {isSubmitting} = this.state;

        let actionArea = null;
        if (respondedStatus === 'accepted') {
            actionArea = (
                <div style={style.statusAccepted}>
                    <FormattedMessage
                        id='todo.post.accepted'
                        defaultMessage='Added to your list'
                    />
                </div>
            );
        } else if (respondedStatus === 'declined') {
            actionArea = (
                <div style={style.statusDeclined}>
                    <FormattedMessage
                        id='todo.post.declined'
                        defaultMessage='Declined'
                    />
                </div>
            );
        } else if (propsData.issueID) {
            actionArea = (
                <div style={style.buttonRow}>
                    <button
                        type='button'
                        className='btn btn-primary btn-sm'
                        style={style.acceptButton}
                        disabled={isSubmitting}
                        onClick={this.handleAccept}
                    >
                        <FormattedMessage
                            id='todo.post.accept'
                            defaultMessage='Add to my list'
                        />
                    </button>
                    <button
                        type='button'
                        className='btn btn-tertiary btn-sm'
                        style={style.declineButton}
                        disabled={isSubmitting}
                        onClick={this.handleDecline}
                    >
                        <FormattedMessage
                            id='todo.post.decline'
                            defaultMessage='Decline'
                        />
                    </button>
                </div>
            );
        }

        return (
            <div style={style.container}>
                {post.message && (
                    <div style={style.headerMessage}>
                        {post.message}
                    </div>
                )}
                <div style={style.card}>
                    <div style={style.todoTitle}>
                        {propsData.todo}
                    </div>
                    {propsData.description && (
                        <div style={style.description}>
                            {propsData.description}
                        </div>
                    )}
                    {propsData.postPermalink && (
                        <div style={style.permalink}>
                            <a
                                href={propsData.postPermalink}
                                target='_blank'
                                rel='noopener noreferrer'
                            >
                                <FormattedMessage
                                    id='todo.post.permalink'
                                    defaultMessage='View original message'
                                />
                            </a>
                        </div>
                    )}
                    {actionArea}
                </div>
            </div>
        );
    }
}

const getStyle = makeStyleFromTheme((theme) => {
    return {
        container: {
            marginTop: '4px',
        },
        headerMessage: {
            marginBottom: '6px',
        },
        card: {
            borderLeft: `4px solid ${theme.buttonBg}`,
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.04),
            borderRadius: '4px',
            padding: '10px 12px',
        },
        todoTitle: {
            fontWeight: 600,
            color: theme.centerChannelColor,
            wordBreak: 'break-word',
        },
        description: {
            marginTop: '4px',
            fontSize: '13px',
            color: changeOpacity(theme.centerChannelColor, 0.8),
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
        },
        permalink: {
            marginTop: '6px',
            fontSize: '12px',
        },
        buttonRow: {
            display: 'flex',
            gap: '8px',
            marginTop: '10px',
        },
        acceptButton: {
            marginRight: '8px',
        },
        declineButton: {
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.08),
            color: theme.centerChannelColor,
        },
        statusAccepted: {
            marginTop: '10px',
            fontSize: '13px',
            fontWeight: 600,
            color: theme.onlineIndicator || '#3db887',
        },
        statusDeclined: {
            marginTop: '10px',
            fontSize: '13px',
            fontWeight: 600,
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
    };
});
