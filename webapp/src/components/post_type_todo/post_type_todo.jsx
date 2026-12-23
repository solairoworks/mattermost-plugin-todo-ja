import React from 'react';
import PropTypes from 'prop-types';

import {makeStyleFromTheme, changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {t} from '../../i18n';
import {getOldTaskMeta} from '../../task_meta';

import CardIcon from './card_icon';
import CardRows from './card_rows';
import {buildReassignPrefill, getCardTasks} from './card_utils';
import FollowUpButtons from './follow_up_buttons';
import MentionText from './mention_text';

export default class PostTypeTodo extends React.PureComponent {
    static propTypes = {
        post: PropTypes.object.isRequired,
        theme: PropTypes.object.isRequired,
        actions: PropTypes.shape({
            accept: PropTypes.func.isRequired,
            decline: PropTypes.func,
            remove: PropTypes.func.isRequired,
            cardFollowUp: PropTypes.func,
            startReassign: PropTypes.func,
        }).isRequired,
        enabledRanks: PropTypes.array,
    };

    constructor(props) {
        super(props);

        const propsData = (props.post && props.post.props) || {};
        this.state = {
            isSubmitting: false,
            confirmingDecline: false,
            respondedStatus: propsData.respondedStatus || '',
            followUp: '',
        };
    }

    getRespondedStatus = () => {
        const propsData = (this.props.post && this.props.post.props) || {};
        return propsData.respondedStatus || this.state.respondedStatus || '';
    };

    // Answer to a declined card (added in this fork): "reassign" or "ack" hides both buttons for good.
    getFollowUp = () => {
        const propsData = (this.props.post && this.props.post.props) || {};
        return propsData.followUp || this.state.followUp || '';
    };

    answerFollowUp = (action) => {
        const {post, actions, enabledRanks} = this.props;
        if (this.getFollowUp()) {
            return;
        }
        this.setState({followUp: action});
        if (actions.cardFollowUp) {
            Promise.resolve(actions.cardFollowUp(post.id, action)).catch(() => null);
        }
        if (action === 'reassign' && actions.startReassign) {
            const propsData = (post && post.props) || {};
            actions.startReassign(buildReassignPrefill(getCardTasks(propsData, 'declined')[0], enabledRanks));
        }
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
        case 'reopened':
            return {accentColor: warningColor, badgeText: t('todo.post.reopened')};
        case 'help':
            return {accentColor: warningColor, badgeText: t('todo.post.help')};
        case 'bumped':
            return {accentColor: warningColor, badgeText: t('todo.post.bumped')};
        case 'blocked':
            return {accentColor: dangerColor, badgeText: t('todo.post.blocked')};
        default:
            return {accentColor: primaryColor, badgeText: ''};
        }
    };

    renderPermalink = (postPermalink, style) => {
        if (!postPermalink) {
            return null;
        }
        return (
            <div style={style.permalink}>
                <a
                    href={postPermalink}
                    target='_blank'
                    rel='noopener noreferrer'
                >
                    {t('todo.post.permalink')}
                </a>
            </div>
        );
    };

    renderCardBody = (propsData, cardType, style) => {
        const {theme} = this.props;
        const tasks = getCardTasks(propsData, cardType);

        if (cardType === 'reminder') {
            return tasks.map((task, index) => (
                <div
                    key={task.key}
                    style={index > 0 ? style.taskSeparator : null}
                >
                    <CardRows
                        task={task}
                        theme={theme}
                    />
                    {this.renderPermalink(task.postPermalink, style)}
                </div>
            ));
        }

        const isEdited = cardType === 'edited';
        return (
            <React.Fragment>
                <CardRows
                    task={tasks[0]}
                    oldTodo={isEdited ? propsData.oldTodo : ''}
                    oldDescription={isEdited ? propsData.oldDescription : ''}
                    oldMeta={isEdited ? getOldTaskMeta(propsData) : null}
                    theme={theme}
                />
                {this.renderPermalink(propsData.postPermalink, style)}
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

        // Only the requester's own DM gets the buttons; a reply in a thread is seen by others too.
        if (cardType === 'declined' && !post.root_id && !this.getFollowUp()) {
            actionArea = (
                <FollowUpButtons
                    style={style}
                    onReassign={() => this.answerFollowUp('reassign')}
                    onAck={() => this.answerFollowUp('ack')}
                />
            );
        }

        return (
            <div style={style.container}>
                {headerText && (
                    <div style={style.headerRow}>
                        <CardIcon
                            type={effectiveType}
                            color={visualMeta.accentColor}
                        />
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
        taskSeparator: {
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: `1px solid ${changeOpacity(theme.centerChannelColor, 0.08)}`,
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
