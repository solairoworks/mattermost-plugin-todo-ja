import React from 'react';
import PropTypes from 'prop-types';

import {makeStyleFromTheme, changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {t} from '../../i18n';

import MentionText from './mention_text';

export default class PostTypeTodo extends React.PureComponent {
    static propTypes = {
        post: PropTypes.object.isRequired,
        theme: PropTypes.object.isRequired,
        actions: PropTypes.shape({
            accept: PropTypes.func.isRequired,
            decline: PropTypes.func,
            remove: PropTypes.func.isRequired,
        }).isRequired,
    };

    constructor(props) {
        super(props);

        const propsData = (props.post && props.post.props) || {};
        this.state = {
            isSubmitting: false,
            confirmingDecline: false,
            respondedStatus: propsData.respondedStatus || '',
        };
    }

    getRespondedStatus = () => {
        const propsData = (this.props.post && this.props.post.props) || {};
        return propsData.respondedStatus || this.state.respondedStatus || '';
    };

    getIssueID = () => {
        const propsData = (this.props.post && this.props.post.props) || {};
        return propsData.issueID || propsData.issueId || '';
    };

    handleAccept = async () => {
        const {post, actions} = this.props;
        const issueID = this.getIssueID();

        if (!issueID || this.state.isSubmitting || this.getRespondedStatus()) {
            return;
        }

        this.setState({isSubmitting: true, confirmingDecline: false});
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

    handleOpenDeclineConfirm = () => {
        if (this.state.isSubmitting || this.getRespondedStatus()) {
            return;
        }
        this.setState({confirmingDecline: true});
    };

    handleCancelDecline = () => {
        if (this.state.isSubmitting) {
            return;
        }
        this.setState({confirmingDecline: false});
    };

    handleConfirmDecline = async () => {
        const {post, actions} = this.props;
        const issueID = this.getIssueID();

        if (!issueID || this.state.isSubmitting || this.getRespondedStatus()) {
            return;
        }

        const declineAction = actions.decline || actions.remove;
        this.setState({isSubmitting: true});
        try {
            await declineAction(issueID, post.id);
            this.setState({
                isSubmitting: false,
                confirmingDecline: false,
                respondedStatus: 'declined',
            });
        } catch (error) {
            this.setState({isSubmitting: false});
        }
    };

    renderCardIcon = (effectiveType, color) => {
        const commonProps = {
            width: '16',
            height: '16',
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: color,
            strokeWidth: '2',
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            style: {flexShrink: 0},
        };

        switch (effectiveType) {
        case 'accepted':
        case 'completed':
            return (
                <svg {...commonProps}>
                    <path d='M22 11.08V12a10 10 0 1 1-5.93-9.14'/>
                    <polyline points='22 4 12 14.01 9 11.01'/>
                </svg>
            );
        case 'declined':
            return (
                <svg {...commonProps}>
                    <circle
                        cx='12'
                        cy='12'
                        r='10'
                    />
                    <line
                        x1='4.93'
                        y1='4.93'
                        x2='19.07'
                        y2='19.07'
                    />
                </svg>
            );
        case 'deleted':
            return (
                <svg {...commonProps}>
                    <polyline points='3 6 5 6 21 6'/>
                    <path d='M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'/>
                    <path d='M10 11v6'/>
                    <path d='M14 11v6'/>
                </svg>
            );
        case 'edited':
            return (
                <svg {...commonProps}>
                    <path d='M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/>
                    <path d='M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z'/>
                </svg>
            );
        case 'help':
            return (
                <svg {...commonProps}>
                    <circle
                        cx='12'
                        cy='12'
                        r='10'
                    />
                    <path d='M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'/>
                    <line
                        x1='12'
                        y1='17'
                        x2='12.01'
                        y2='17'
                    />
                </svg>
            );
        case 'bumped':
            return (
                <svg {...commonProps}>
                    <path d='M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9'/>
                    <path d='M13.73 21a2 2 0 0 1-3.46 0'/>
                </svg>
            );
        default:
            return (
                <svg {...commonProps}>
                    <polyline points='9 11 12 14 22 4'/>
                    <path d='M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'/>
                </svg>
            );
        }
    };

    getCardVisualMeta = (effectiveType, theme) => {
        const successColor = theme.onlineIndicator || '#3db887';
        const dangerColor = theme.errorTextColor || '#d24b4e';
        const warningColor = theme.awayIndicator || '#ffbc1f';
        const mutedColor = changeOpacity(theme.centerChannelColor, 0.64);
        const primaryColor = theme.buttonBg;

        switch (effectiveType) {
        case 'accepted':
            return {accentColor: successColor, badgeText: t('todo.post.accepted')};
        case 'completed':
            return {accentColor: successColor, badgeText: t('todo.post.completed')};
        case 'declined':
            return {accentColor: mutedColor, badgeText: t('todo.post.declined')};
        case 'deleted':
            return {accentColor: dangerColor, badgeText: t('todo.post.deleted')};
        case 'edited':
            return {accentColor: primaryColor, badgeText: t('todo.post.edited')};
        case 'help':
            return {accentColor: warningColor, badgeText: t('todo.post.help')};
        case 'bumped':
            return {accentColor: warningColor, badgeText: t('todo.post.bumped')};
        default:
            return {accentColor: primaryColor, badgeText: ''};
        }
    };

    renderCardBody = (propsData, cardType, style) => {
        if (cardType === 'edited') {
            return (
                <div style={style.diffContainer}>
                    <div style={style.diffBlockBefore}>
                        <div style={style.diffLabel}>
                            {t('todo.post.before')}
                        </div>
                        <div style={style.todoTitleMuted}>
                            {propsData.oldTodo}
                        </div>
                        {propsData.oldDescription && (
                            <div style={style.descriptionMuted}>
                                {propsData.oldDescription}
                            </div>
                        )}
                    </div>
                    <div style={style.diffBlockAfter}>
                        <div style={style.diffLabel}>
                            {t('todo.post.after')}
                        </div>
                        <div style={style.todoTitle}>
                            {propsData.todo}
                        </div>
                        {propsData.description && (
                            <div style={style.description}>
                                {propsData.description}
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        return (
            <React.Fragment>
                <div style={style.todoTitle}>
                    {propsData.todo}
                </div>
                {propsData.description && (
                    <div style={style.description}>
                        {propsData.description}
                    </div>
                )}
            </React.Fragment>
        );
    };

    render() {
        const {post, theme} = this.props;
        const propsData = (post && post.props) || {};
        const style = getStyle(theme);
        const respondedStatus = this.getRespondedStatus();
        const issueID = this.getIssueID();
        const cardType = propsData.cardType || (issueID ? 'request' : '');
        const effectiveType = (cardType === 'request' && respondedStatus) ? respondedStatus : cardType;
        const {isSubmitting, confirmingDecline} = this.state;

        const visualMeta = this.getCardVisualMeta(effectiveType, theme);
        const headerText = propsData.message || post.message || '';

        let actionArea = null;
        if (cardType === 'request') {
            if (respondedStatus === 'accepted') {
                actionArea = (
                    <div style={{...style.statusText, color: visualMeta.accentColor}}>
                        {t('todo.post.accepted')}
                    </div>
                );
            } else if (respondedStatus === 'declined') {
                actionArea = (
                    <div style={{...style.statusText, color: visualMeta.accentColor}}>
                        {t('todo.post.declined')}
                    </div>
                );
            } else if (respondedStatus === 'completed') {
                actionArea = (
                    <div style={{...style.statusText, color: visualMeta.accentColor}}>
                        {t('todo.post.completed')}
                    </div>
                );
            } else if (respondedStatus === 'deleted') {
                actionArea = (
                    <div style={{...style.statusText, color: visualMeta.accentColor}}>
                        {t('todo.post.deleted')}
                    </div>
                );
            } else if (issueID && confirmingDecline) {
                actionArea = (
                    <div style={style.confirmBox}>
                        <div style={style.confirmMessage}>
                            {t('todo.confirm.decline.message')}
                        </div>
                        <div style={style.buttonRow}>
                            <button
                                type='button'
                                className='btn btn-danger btn-sm'
                                style={style.acceptButton}
                                disabled={isSubmitting}
                                onClick={this.handleConfirmDecline}
                            >
                                {t('todo.confirm.decline.confirm')}
                            </button>
                            <button
                                type='button'
                                className='btn btn-tertiary btn-sm'
                                style={style.declineButton}
                                disabled={isSubmitting}
                                onClick={this.handleCancelDecline}
                            >
                                {t('todo.common.cancel')}
                            </button>
                        </div>
                    </div>
                );
            } else if (issueID) {
                actionArea = (
                    <div style={style.buttonRow}>
                        <button
                            type='button'
                            className='btn btn-primary btn-sm'
                            style={style.acceptButton}
                            disabled={isSubmitting}
                            onClick={this.handleAccept}
                        >
                            {t('todo.post.accept')}
                        </button>
                        <button
                            type='button'
                            className='btn btn-tertiary btn-sm'
                            style={style.declineButton}
                            disabled={isSubmitting}
                            onClick={this.handleOpenDeclineConfirm}
                        >
                            {t('todo.post.decline')}
                        </button>
                    </div>
                );
            }
        }

        return (
            <div style={style.container}>
                {headerText && (
                    <div style={style.headerRow}>
                        {this.renderCardIcon(effectiveType, visualMeta.accentColor)}
                        <span style={style.headerMessage}>
                            <MentionText text={headerText}/>
                        </span>
                        {visualMeta.badgeText && cardType !== 'request' && (
                            <span
                                style={{
                                    ...style.statusBadge,
                                    color: visualMeta.accentColor,
                                    borderColor: visualMeta.accentColor,
                                }}
                            >
                                {visualMeta.badgeText}
                            </span>
                        )}
                    </div>
                )}
                <div
                    style={{
                        ...style.card,
                        borderLeftColor: visualMeta.accentColor,
                    }}
                >
                    {this.renderCardBody(propsData, cardType, style)}
                    {propsData.postPermalink && (
                        <div style={style.permalink}>
                            <a
                                href={propsData.postPermalink}
                                target='_blank'
                                rel='noopener noreferrer'
                            >
                                {t('todo.post.permalink')}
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
        headerRow: {
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '6px',
            flexWrap: 'wrap',
        },
        headerMessage: {
            fontWeight: 600,
            color: theme.centerChannelColor,
        },
        statusBadge: {
            fontSize: '11px',
            fontWeight: 600,
            padding: '1px 6px',
            borderRadius: '10px',
            border: '1px solid',
            lineHeight: '16px',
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
        todoTitleMuted: {
            fontWeight: 500,
            color: changeOpacity(theme.centerChannelColor, 0.7),
            textDecoration: 'line-through',
            wordBreak: 'break-word',
        },
        description: {
            marginTop: '4px',
            fontSize: '13px',
            color: changeOpacity(theme.centerChannelColor, 0.8),
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
        },
        descriptionMuted: {
            marginTop: '4px',
            fontSize: '13px',
            color: changeOpacity(theme.centerChannelColor, 0.6),
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
        },
        diffContainer: {
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
        },
        diffBlockBefore: {
            padding: '6px 8px',
            borderRadius: '4px',
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.04),
        },
        diffBlockAfter: {
            padding: '6px 8px',
            borderRadius: '4px',
            backgroundColor: changeOpacity(theme.buttonBg, 0.08),
        },
        diffLabel: {
            fontSize: '11px',
            fontWeight: 600,
            color: changeOpacity(theme.centerChannelColor, 0.64),
            marginBottom: '2px',
        },
        permalink: {
            marginTop: '6px',
            fontSize: '12px',
        },
        confirmBox: {
            marginTop: '10px',
            padding: '8px 10px',
            borderRadius: '4px',
            backgroundColor: changeOpacity(theme.errorTextColor || '#d24b4e', 0.08),
        },
        confirmMessage: {
            fontSize: '13px',
            color: theme.centerChannelColor,
        },
        buttonRow: {
            display: 'flex',
            gap: '8px',
            marginTop: '8px',
        },
        acceptButton: {
            marginRight: '8px',
        },
        declineButton: {
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.08),
            color: theme.centerChannelColor,
        },
        statusText: {
            marginTop: '10px',
            fontSize: '13px',
            fontWeight: 600,
        },
    };
});
