import React from 'react';
import PropTypes from 'prop-types';

import {
    makeStyleFromTheme,
    changeOpacity,
} from 'mattermost-redux/utils/theme_utils';

import FullScreenModal from '../modals/modals.jsx';

import './root.scss';
import AutocompleteSelector from '../user_selector/autocomplete_selector.tsx';
import {withI18n} from '../../i18n';

const PostUtils = window.PostUtils;

class Root extends React.Component {
    static propTypes = {
        visible: PropTypes.bool.isRequired,
        message: PropTypes.string.isRequired,
        postID: PropTypes.string.isRequired,
        close: PropTypes.func.isRequired,
        submit: PropTypes.func.isRequired,
        theme: PropTypes.object.isRequired,
        autocompleteUsers: PropTypes.func.isRequired,
        t: PropTypes.func.isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            message: null,
            sendTo: null,
            selectedUser: null,
            attachToThread: false,
            previewMarkdown: false,
        };
    }

    static getDerivedStateFromProps(props, state) {
        if (props.visible && state.message == null) {
            return {message: props.message};
        }
        if (!props.visible && (state.message != null || state.sendTo != null || state.selectedUser != null)) {
            return {
                message: null,
                sendTo: null,
                selectedUser: null,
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

    submit = () => {
        const {submit, close, postID} = this.props;
        const {message, sendTo, attachToThread} = this.state;
        if (attachToThread) {
            submit(message, '', '', sendTo || '', postID);
        } else {
            submit(message, '', '', sendTo || '', '');
        }

        close();
    };

    render() {
        const {visible, theme, close, t} = this.props;

        if (!visible) {
            return null;
        }

        const {message, selectedUser} = this.state;

        const style = getStyle(theme);
        const activeClass = 'btn btn-primary';
        const inactiveClass = 'btn';
        const writeButtonClass = this.state.previewMarkdown ?
            inactiveClass :
            activeClass;
        const previewButtonClass = this.state.previewMarkdown ?
            activeClass :
            inactiveClass;

        return (
            <FullScreenModal
                show={visible}
                onClose={close}
            >
                <div
                    style={style.modal}
                    className='ToDoPluginRootModal'
                >
                    <h1>{t('todo.root_modal.heading')}</h1>
                    <div className='todoplugin-issue'>
                        <h2>{t('todo.root_modal.message_heading')}</h2>
                        <div className='btn-group'>
                            <button
                                className={writeButtonClass}
                                onClick={() => {
                                    this.setState({previewMarkdown: false});
                                }}
                            >
                                {t('todo.root_modal.write')}
                            </button>
                            <button
                                className={previewButtonClass}
                                onClick={() => {
                                    this.setState({previewMarkdown: true});
                                }}
                            >
                                {t('todo.root_modal.preview')}
                            </button>
                        </div>
                        {this.state.previewMarkdown ? (
                            <div
                                className='todoplugin-input'
                                style={style.markdown}
                            >
                                {PostUtils.messageHtmlToComponent(
                                    PostUtils.formatText(this.state.message),
                                )}
                            </div>
                        ) : (
                            <textarea
                                className='todoplugin-input'
                                style={style.textarea}
                                value={message}
                                onChange={(e) =>
                                    this.setState({message: e.target.value})
                                }
                            />
                        )}
                    </div>
                    {this.props.postID && (
                        <div className='todoplugin-add-to-thread'>
                            <input
                                type='checkbox'
                                checked={this.state.attachToThread}
                                onChange={this.handleAttachChange}
                            />
                            <b>{' ' + t('todo.form.add_to_thread')}</b>
                            <div className='help-text'>
                                {' ' + t('todo.form.add_to_thread_help')}
                            </div>
                        </div>
                    )}
                    <div>
                        <AutocompleteSelector
                            id='send_to_user'
                            value={selectedUser}
                            loadOptions={this.props.autocompleteUsers}
                            onChange={(selected) =>
                                this.setState({
                                    selectedUser: selected || null,
                                    sendTo: selected?.username || null,
                                })
                            }
                            label={t('todo.form.send_to_user')}
                            helpText={t('todo.form.send_to_user_help')}
                            placeholder={''}
                            theme={theme}
                        />
                    </div>
                    <div className='todoplugin-button-container'>
                        <button
                            className={'btn btn-primary'}
                            style={
                                message ? style.button : style.inactiveButton
                            }
                            onClick={this.submit}
                            disabled={!message}
                        >
                            {t('todo.root_modal.heading')}
                        </button>
                    </div>
                    <div className='todoplugin-divider'/>
                    <div className='todoplugin-clarification'>
                        <div className='todoplugin-question'>
                            {t('todo.root_modal.q1')}
                        </div>
                        <div className='todoplugin-answer'>
                            {t('todo.root_modal.a1')}
                        </div>
                        <div className='todoplugin-question'>
                            {t('todo.root_modal.q2')}
                        </div>
                        <div className='todoplugin-answer'>
                            {t('todo.root_modal.a2')}
                        </div>
                    </div>
                </div>
            </FullScreenModal>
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
    };
});

export default withI18n(Root);
