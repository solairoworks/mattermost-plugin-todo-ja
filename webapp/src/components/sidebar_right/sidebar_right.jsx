// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import PropTypes from 'prop-types';
import Scrollbars from 'react-custom-scrollbars';
import {Tooltip, OverlayTrigger} from 'react-bootstrap';

import AddIssue from '../add_issue';
import Button from '../../widget/buttons/button';
import TodoToast from '../../widget/todo_toast';
import CompassIcon from '../icons/compassIcons';

import Menu from '../../widget/menu';
import MenuItem from '../../widget/menuItem';
import MenuWrapper from '../../widget/menuWrapper';

import ToDoIssues from '../todo_issues';
import TodoHistory, {HistoryViewName, DeletedViewName} from '../todo_history';
import {isKeyPressed} from '../../utils.js';
import Constants from '../../constants';
import {withI18n} from '../../i18n';

import './sidebar_right.scss';

export function renderView(props) {
    return (
        <div
            {...props}
            className='scrollbar--view'
        />);
}

export function renderThumbHorizontal(props) {
    return (
        <div
            {...props}
            className='scrollbar--horizontal'
        />);
}

export function renderThumbVertical(props) {
    return (
        <div
            {...props}
            className='scrollbar--vertical'
        />);
}

const MyListName = 'my';
const OutListName = 'out';
const InListName = 'in';

const ActiveViewName = 'active';

class SidebarRight extends React.PureComponent {
    static propTypes = {
        myIssues: PropTypes.array.isRequired,
        inIssues: PropTypes.array.isRequired,
        outIssues: PropTypes.array.isRequired,
        history: PropTypes.shape({
            retention_days: PropTypes.number,
            entries: PropTypes.array,
        }),
        todoToast: PropTypes.object,
        closeTodoToast: PropTypes.func,
        theme: PropTypes.object.isRequired,
        siteURL: PropTypes.string.isRequired,
        rhsState: PropTypes.string,
        t: PropTypes.func.isRequired,
        actions: PropTypes.shape({
            remove: PropTypes.func.isRequired,
            complete: PropTypes.func.isRequired,
            accept: PropTypes.func.isRequired,
            decline: PropTypes.func,
            bump: PropTypes.func.isRequired,
            requestHelp: PropTypes.func,
            fetchAllIssueLists: PropTypes.func.isRequired,
            fetchHistory: PropTypes.func,
            openAddCard: PropTypes.func.isRequired,
            closeAddCard: PropTypes.func.isRequired,
            openAssigneeModal: PropTypes.func.isRequired,
            setVisible: PropTypes.func.isRequired,
            telemetry: PropTypes.func.isRequired,
            closeTodoToast: PropTypes.func,
        }).isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            list: props.rhsState || MyListName,
            view: ActiveViewName,
            showInbox: true,
            showMy: true,
            addTodo: false,
        };
    }

    openList(listName) {
        const nextList = listName || MyListName;
        this.setState({
            list: nextList,
            view: ActiveViewName,
            showInbox: true,
            showMy: true,
        });
    }

    openView(view) {
        this.setState({view});
        if (view !== ActiveViewName && this.props.actions.fetchHistory) {
            this.props.actions.fetchHistory();
        }
    }

    renderViewTabs() {
        const {t} = this.props;
        const views = [
            {name: ActiveViewName, label: t('todo.rhs.view.active')},
            {name: HistoryViewName, label: t('todo.rhs.view.history')},
            {name: DeletedViewName, label: t('todo.rhs.view.deleted')},
        ];
        return (
            <div className='todolist-tabs todolist-tabs--views'>
                {views.map((v) => (
                    <div
                        key={v.name}
                        className={`todolist-tab ${this.state.view === v.name ? 'selected' : ''}`}
                        onClick={() => this.openView(v.name)}
                    >
                        {v.label}
                    </div>
                ))}
            </div>
        );
    }

    toggleInbox() {
        this.props.actions.telemetry('toggle_inbox', {action: this.state.showInbox ? 'collapse' : 'expand'});
        this.setState({showInbox: !this.state.showInbox});
    }

    toggleMy() {
        this.props.actions.telemetry('toggle_my', {action: this.state.showMy ? 'collapse' : 'expand'});
        this.setState({showMy: !this.state.showMy});
    }

    componentDidMount() {
        document.addEventListener('keydown', this.handleKeypress);
        this.props.actions.fetchAllIssueLists();
        if (this.props.actions.fetchHistory) {
            this.props.actions.fetchHistory();
        }
        this.props.actions.setVisible(true);
    }

    componentWillUnmount() {
        document.removeEventListener('keydown', this.handleKeypress);
        this.props.actions.setVisible(false);
    }

    handleKeypress = (e) => {
        if (e.altKey && isKeyPressed(e, Constants.KeyCodes.A)) {
            e.preventDefault();
            this.setState({view: ActiveViewName});
            this.props.actions.openAddCard('');
        }
    };

    componentDidUpdate(prevProps) {
        if (prevProps.rhsState !== this.props.rhsState && this.props.rhsState) {
            this.openList(this.props.rhsState);
        }
    }

    addTodoItem() {
        this.props.actions.openAddCard('');
    }

    closeAddBox = () => {
        this.props.actions.closeAddCard();
    }

    handleCloseTodoToast = () => {
        if (this.props.actions && this.props.actions.closeTodoToast) {
            this.props.actions.closeTodoToast();
        } else if (this.props.closeTodoToast) {
            this.props.closeTodoToast();
        }
    }

    render() {
        const {t} = this.props;
        const style = getStyle();
        let todos = [];
        let listHeading = t('todo.rhs.my_todos');
        let addButton = '';
        let inboxList = [];

        switch (this.state.list) {
        case InListName:
            todos = this.props.inIssues;
            listHeading = t('todo.sidebar.incoming_todos');
            inboxList = [];
            break;
        case OutListName:
            todos = this.props.outIssues;
            listHeading = t('todo.rhs.sent_todos');
            addButton = t('todo.rhs.request_todo');
            break;
        case MyListName:
        default:
            todos = this.props.myIssues;
            addButton = t('todo.rhs.add_todo');
            inboxList = (this.props.inIssues || []).filter((issue) => !issue.accepted);
            break;
        }

        let inbox;

        if (inboxList.length > 0) {
            const actionName = this.state.showInbox ? (
                <CompassIcon
                    style={style.todoHeaderIcon}
                    icon='chevron-down'
                />
            ) : (
                <CompassIcon
                    style={style.todoHeaderIcon}
                    icon='chevron-right'
                />
            );
            inbox = (
                <div>
                    <div
                        className='todo-separator'
                        onClick={() => this.toggleInbox()}
                    >
                        {actionName}
                        <div>{t('todo.rhs.incoming_todos_count', {count: inboxList.length})}</div>
                    </div>
                    {this.state.showInbox && (
                        <ToDoIssues
                            issues={inboxList}
                            theme={this.props.theme}
                            list={InListName}
                            remove={this.props.actions.remove}
                            complete={this.props.actions.complete}
                            accept={this.props.actions.accept}
                            decline={this.props.actions.decline}
                            bump={this.props.actions.bump}
                            requestHelp={this.props.actions.requestHelp}
                            siteURL={this.props.siteURL}
                        />
                    )}
                </div>
            );
        }

        let separator;
        if ((inboxList.length > 0) && (todos.length > 0)) {
            const actionName = this.state.showMy ? (
                <CompassIcon
                    style={style.todoHeaderIcon}
                    icon='chevron-down'
                />
            ) : (
                <CompassIcon
                    style={style.todoHeaderIcon}
                    icon='chevron-right'
                />
            );
            separator = (
                <div
                    className='todo-separator'
                    onClick={() => this.toggleMy()}
                >
                    {actionName}
                    {t('todo.rhs.my_todos_count', {count: todos.length})}
                </div>
            );
        }

        return (
            <React.Fragment>
                <Scrollbars
                    autoHide={true}
                    autoHideTimeout={500}
                    autoHideDuration={500}
                    renderThumbHorizontal={renderThumbHorizontal}
                    renderThumbVertical={renderThumbVertical}
                    renderView={renderView}
                    className='SidebarRight'
                >
                    <div className='todolist-header'>
                        <MenuWrapper>
                            <button
                                className='todolist-header__dropdown'
                            >
                                {listHeading}
                                <CompassIcon
                                    style={style.todoHeaderIcon}
                                    icon='chevron-down'
                                />
                            </button>
                            <Menu position='right'>
                                <MenuItem
                                    onClick={() => this.openList(MyListName)}
                                    action={() => this.openList(MyListName)}
                                    text={t('todo.rhs.my_todos')}
                                />
                                <MenuItem
                                    onClick={() => this.openList(InListName)}
                                    action={() => this.openList(InListName)}
                                    text={t('todo.sidebar.incoming_todos')}
                                />
                                <MenuItem
                                    onClick={() => this.openList(OutListName)}
                                    action={() => this.openList(OutListName)}
                                    text={t('todo.rhs.sent_todos')}
                                />
                            </Menu>
                        </MenuWrapper>
                        {this.state.list === MyListName && this.state.view === ActiveViewName && (
                            <OverlayTrigger
                                id='addOverlay'
                                placement={'bottom'}
                                overlay={(
                                    <Tooltip
                                        id='addTooltip'
                                    >
                                        <div className='shortcut-line'>
                                            <mark className='shortcut-key shortcut-key--tooltip'>{'OPT'}</mark>
                                            <mark className='shortcut-key shortcut-key--tooltip'>{'A'}</mark>
                                        </div>
                                    </Tooltip>
                                )}
                            >
                                <div>
                                    <Button
                                        emphasis='primary'
                                        icon={<CompassIcon icon='plus'/>}
                                        size='small'
                                        onClick={() => {
                                            this.props.actions.telemetry('rhs_add', {
                                                list: this.state.list,
                                            });
                                            this.addTodoItem();
                                        }}
                                    >
                                        {addButton}
                                    </Button>
                                </div>
                            </OverlayTrigger>
                        )}
                    </div>
                    {this.renderViewTabs()}
                    {this.state.view === ActiveViewName ? (
                        <div>
                            {inbox}
                            {separator}
                            <AddIssue
                                theme={this.props.theme}
                                closeAddBox={this.closeAddBox}
                            />
                            {((inboxList.length === 0) || (this.state.showMy && todos.length > 0)) && (
                                <ToDoIssues
                                    issues={todos}
                                    theme={this.props.theme}
                                    list={this.state.list}
                                    remove={this.props.actions.remove}
                                    complete={this.props.actions.complete}
                                    accept={this.props.actions.accept}
                                    decline={this.props.actions.decline}
                                    bump={this.props.actions.bump}
                                    requestHelp={this.props.actions.requestHelp}
                                    siteURL={this.props.siteURL}
                                />
                            )}
                        </div>
                    ) : (
                        <TodoHistory
                            entries={(this.props.history && this.props.history.entries) || []}
                            retentionDays={(this.props.history && this.props.history.retention_days) || 0}
                            list={this.state.list}
                            view={this.state.view}
                            theme={this.props.theme}
                            siteURL={this.props.siteURL}
                        />
                    )}
                </Scrollbars>
                {this.props.todoToast && (
                    <TodoToast
                        todoToast={this.props.todoToast}
                        closeTodoToast={this.handleCloseTodoToast}
                    />
                )}
            </React.Fragment>
        );
    }
}

const getStyle = () => {
    return {
        todoHeaderIcon: {
            fontSize: 18,
            marginLeft: 2,
        },
    };
};

export default withI18n(SidebarRight);
