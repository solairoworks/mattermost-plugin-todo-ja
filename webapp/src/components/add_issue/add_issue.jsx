import React from 'react';
import PropTypes from 'prop-types';

import {
    makeStyleFromTheme,
    changeOpacity,
} from 'mattermost-redux/utils/theme_utils';

import TextareaAutosize from 'react-textarea-autosize';

import Button from '../../widget/buttons/button';
import Chip from '../../widget/chip/chip';
import UserDisplayName from '../user_selector/user_display_name';
import './add_issue.scss';
import CompassIcon from '../icons/compassIcons';
import {getProfilePicture} from '../../utils';
import {withI18n} from '../../i18n';
import {getAddedToast} from '../../bulk_assign';
import {FORM_KEY_ACTION, getFormKeyAction, getSubmitKeyLabel, hasTitle} from '../../form_keys';
import TaskMetaFields from '../task_meta/task_meta_fields';
import LineIcon from '../icons/line_icon';
import PostPermalink from '../todo_item/post_permalink';

const EMPTY_META = {dueDate: '', dueTime: '', rank: ''};

const PostUtils = window.PostUtils;

class AddIssue extends React.PureComponent {
    static propTypes = {
        visible: PropTypes.bool.isRequired,
        message: PropTypes.string.isRequired,
        postPermalink: PropTypes.string,
        postID: PropTypes.string.isRequired,
        prefill: PropTypes.shape({
            description: PropTypes.string,
            meta: PropTypes.object,
        }),
        assignees: PropTypes.array.isRequired,
        teammateNameDisplay: PropTypes.string,
        closeAddBox: PropTypes.func.isRequired,
        submit: PropTypes.func.isRequired,
        theme: PropTypes.object.isRequired,
        openAssigneeModal: PropTypes.func.isRequired,
        removeAssignee: PropTypes.func.isRequired,
        setAssignees: PropTypes.func.isRequired,
        openTodoToast: PropTypes.func,
        currentList: PropTypes.string,
        currentUsername: PropTypes.string,
        t: PropTypes.func.isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            message: props.message || '',
            postPermalink: props.postPermalink || '',
            description: '',
            meta: EMPTY_META,
            attachToThread: false,
            previewMarkdown: false,
            isTyping: false,
            focusedField: '',
            hintField: 'title',
            prefillSeen: props.prefill || null,
        };
        this.titleRef = React.createRef();
    }

    static getDerivedStateFromProps(props, state) {
        // A task handed over from a declined card (added in this fork) replaces whatever the form holds.
        if (props.prefill && props.prefill !== state.prefillSeen) {
            return {
                prefillSeen: props.prefill,
                message: props.message,
                postPermalink: props.postPermalink,
                description: props.prefill.description || '',
                meta: {...EMPTY_META, ...props.prefill.meta},
                attachToThread: false,
                previewMarkdown: false,
                isTyping: false,
            };
        }
        if (state.isTyping) {
            return null;
        }
        if (props.visible && (props.message !== state.message || props.postPermalink !== state.postPermalink)) {
            return {
                message: props.message,
                postPermalink: props.postPermalink,
            };
        }
        if (!props.visible && state.message) {
            return {
                message: '',
                postPermalink: '',
                description: '',
                meta: EMPTY_META,
                attachToThread: false,
                previewMarkdown: false,
            };
        }
        return null;
    }

    handleAttachChange = (e) => {
        const value = e.target.checked;
        if (value !== this.state.attachToThread) {
            this.setState({
                attachToThread: value,
            });
        }
    };

    close = () => {
        const {closeAddBox, removeAssignee} = this.props;
        this.setState({
            message: '',
            description: '',
            meta: EMPTY_META,
            postPermalink: '',
            attachToThread: false,
            previewMarkdown: false,
            isTyping: false,
        });
        removeAssignee();
        closeAddBox();
    };

    submit = () => {
        const {submit, postID, assignees, closeAddBox, removeAssignee} = this.props;
        const {message, postPermalink, description, meta, attachToThread} = this.state;
        const usernames = assignees.map((assignee) => assignee.username);

        this.setState({
            message: '',
            description: '',
            meta: EMPTY_META,
            postPermalink: '',
            attachToThread: false,
            previewMarkdown: false,
            isTyping: false,
        });

        const request = submit(message, postPermalink, description, usernames, attachToThread ? postID : '', meta);
        Promise.resolve(request).then((result) => {
            if (!result || !result.error) {
                this.tellWhatWasAdded(assignees, result && result.results);
            }
        });

        removeAssignee();
        closeAddBox();
    };

    // Say where the task went when it is not on screen, how many were added, or who did not get it.
    tellWhatWasAdded = (assignees, results) => {
        const {currentList, currentUsername, teammateNameDisplay, openTodoToast, t} = this.props;
        if (!openTodoToast) {
            return;
        }
        const toast = getAddedToast({results, assignees, currentUsername, currentList, teammateNameDisplay, t});
        if (toast) {
            openTodoToast(toast);
        }
    };

    removeOne = (user) => {
        const {assignees, setAssignees, removeAssignee} = this.props;
        const rest = assignees.filter((assignee) => assignee.id !== user.id);
        if (rest.length > 0) {
            setAssignees(rest);
        } else {
            removeAssignee();
        }
    };

    onKeyDown = (e) => {
        const action = getFormKeyAction(e);
        if (action === FORM_KEY_ACTION.CANCEL) {
            this.close();
            return;
        }
        if (action !== FORM_KEY_ACTION.SUBMIT) {
            return;
        }

        e.preventDefault();
        if (hasTitle(this.state.message)) {
            this.submit();
        } else if (this.titleRef.current) {
            this.titleRef.current.focus();
        }
    };

    handleFocus = (field) => {
        this.setState({focusedField: field, hintField: field});
    };

    handleBlur = (field) => {
        if (this.state.focusedField === field) {
            this.setState({focusedField: ''});
        }
    };

    handleInputChange = (e, field) => {
        this.setState({
            [field]: e.target.value,
            isTyping: true,
        });
    };

    render() {
        const {assignees, visible, theme, t} = this.props;

        if (!visible) {
            return null;
        }

        const {message, description, postPermalink, focusedField, hintField} = this.state;
        const style = getStyle(theme);

        return (
            <div className='AddIssueBox'>
                <div className='AddIssueBox__body'>
                    <div className='AddIssueBox__check'/>
                    <div className='AddIssueBox__content'>
                        <div className='todoplugin-issue'>
                            {this.state.previewMarkdown ? (
                                <div
                                    className='todoplugin-input'
                                    style={style.markdown}
                                >
                                    {PostUtils.messageHtmlToComponent(
                                        PostUtils.formatText(message),
                                    )}
                                </div>
                            ) : (
                                <React.Fragment>
                                    <TextareaAutosize
                                        ref={this.titleRef}
                                        style={style.textareaResizeMessage}
                                        placeholder={t('todo.form.title_placeholder')}
                                        autoFocus={true}
                                        onKeyDown={(e) => this.onKeyDown(e)}
                                        onFocus={() => this.handleFocus('title')}
                                        onBlur={() => this.handleBlur('title')}
                                        value={message}
                                        onChange={(e) => this.handleInputChange(e, 'message')}
                                    />
                                    <TextareaAutosize
                                        style={style.textareaResizeDescription}
                                        placeholder={t('todo.form.description_placeholder')}
                                        onKeyDown={(e) => this.onKeyDown(e)}
                                        value={description}
                                        onChange={(e) => this.handleInputChange(e, 'description')}
                                        onFocus={() => this.handleFocus('description')}
                                        onBlur={() => this.handleBlur('description')}
                                    />
                                    {/* Hidden rather than removed: the buttons below must not move when a field loses focus, or the click on them misses. */}
                                    <div
                                        className='todoplugin-key-hint'
                                        style={{...style.keyHint, visibility: focusedField ? 'visible' : 'hidden'}}
                                    >
                                        {t(hintField === 'title' ? 'todo.form.title_hint' : 'todo.form.description_hint', {key: getSubmitKeyLabel()})}
                                    </div>
                                </React.Fragment>
                            )}
                            {postPermalink && (
                                <div className='todoplugin-source'>
                                    <LineIcon name='link'/>
                                    <span className='todoplugin-source__label'>{t('todo.detail.source')}</span>
                                    <PostPermalink postPermalink={postPermalink}/>
                                </div>
                            )}
                        </div>
                        <TaskMetaFields
                            value={this.state.meta}
                            onChange={(meta) => this.setState({meta})}
                        />
                        {this.props.postID && (
                            <div className='todo-add-issue'>
                                <label>
                                    <input
                                        type='checkbox'
                                        checked={this.state.attachToThread}
                                        onChange={this.handleAttachChange}
                                    />
                                    <b>{' ' + t('todo.form.add_to_thread')}</b>
                                </label>
                                <div className='help-text'>
                                    {t('todo.form.add_to_thread_help')}
                                </div>
                            </div>
                        )}

                        <div
                            className='todoplugin-assignees'
                            style={style.chipsContainer}
                        >
                            {assignees.length === 0 && (
                                <Chip
                                    icon={<CompassIcon icon='account-outline'/>}
                                    onClick={() => this.props.openAssigneeModal()}
                                >
                                    {t('todo.form.assign_to')}
                                </Chip>
                            )}
                            {assignees.map((user) => (
                                <span
                                    key={user.id}
                                    className='todoplugin-assignee'
                                >
                                    <button
                                        type='button'
                                        className='todoplugin-assignee__name'
                                        onClick={() => this.props.openAssigneeModal()}
                                    >
                                        <img
                                            style={style.assigneeImage}
                                            src={getProfilePicture(user)}
                                            alt={user.username}
                                        />
                                        <span><UserDisplayName user={user}/></span>
                                    </button>
                                    <button
                                        type='button'
                                        className='todoplugin-assignee__remove'
                                        aria-label={t('todo.form.remove_assignee', {name: user.username})}
                                        onClick={() => this.removeOne(user)}
                                    >
                                        <CompassIcon icon='close'/>
                                    </button>
                                </span>
                            ))}
                        </div>
                        {assignees.length > 1 && (
                            <div
                                className='todoplugin-key-hint'
                                style={style.keyHint}
                            >
                                {t('todo.form.bulk_note', {count: assignees.length})}
                            </div>
                        )}
                    </div>
                </div>
                <div
                    className='todoplugin-button-container'
                    style={style.buttons}
                >
                    <Button
                        emphasis='tertiary'
                        size='small'
                        onClick={this.close}
                    >
                        {t('todo.common.cancel')}
                    </Button>
                    <Button
                        emphasis='primary'
                        size='small'
                        onClick={this.submit}
                        disabled={!hasTitle(message)}
                    >
                        {assignees.length > 1 ? t('todo.form.save_count', {count: assignees.length}) : t('todo.common.save')}
                    </Button>
                </div>
            </div>
        );
    }
}

const getStyle = makeStyleFromTheme((theme) => {
    return {
        modal: {
            color: changeOpacity(theme.centerChannelColor, 0.88),
        },
        textarea: {
            backgroundColor: theme.centerChannelBg,
        },
        helpText: {
            color: changeOpacity(theme.centerChannelColor, 0.64),
        },
        button: {
            color: theme.buttonColor,
            backgroundColor: theme.buttonBg,
            marginRight: 4,
            fontSize: 11,
            height: 24,
            padding: '0 10px',
        },
        inactiveButton: {
            color: changeOpacity(theme.buttonColor, 0.88),
            backgroundColor: changeOpacity(theme.buttonBg, 0.32),
        },
        markdown: {
            minHeight: '149px',
            fontSize: '16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'end',
        },
        assigneeImage: {
            width: 12,
            height: 12,
            marginRight: 6,
            borderRadius: 12,
        },
        buttons: {
            marginTop: 16,
        },
        chipsContainer: {
            marginTop: 8,
        },
        textareaResizeMessage: {
            border: 0,
            padding: 0,
            fontSize: 14,
            width: '100%',
            backgroundColor: 'transparent',
            resize: 'none',
            boxShadow: 'none',
        },
        textareaResizeDescription: {
            fontSize: 12,
            color: changeOpacity(theme.centerChannelColor, 0.72),
            marginTop: 1,
            border: 0,
            padding: 0,
            width: '100%',
            backgroundColor: 'transparent',
            resize: 'none',
            boxShadow: 'none',
        },
        keyHint: {
            marginTop: 4,
            fontSize: 11,
            color: changeOpacity(theme.centerChannelColor, 0.56),
        },
    };
});

export default withI18n(AddIssue);
