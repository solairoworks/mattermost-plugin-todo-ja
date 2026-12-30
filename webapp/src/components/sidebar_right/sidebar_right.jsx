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

import TodoHistory, {HistoryViewName, DeletedViewName} from '../todo_history';
import {isKeyPressed} from '../../utils.js';
import Constants from '../../constants';
import {withI18n} from '../../i18n';

import ActiveTasks from './active_tasks';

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
            bump: PropTypes.func.isRequired,
            fetchAllIssueLists: PropTypes.func.isRequired,
            fetchHistory: PropTypes.func,
            ensureConfig: PropTypes.func.isRequired,
            openAddCard: PropTypes.func.isRequired,
            closeAddCard: PropTypes.func.isRequired,
            openAssigneeModal: PropTypes.func.isRequired,
            setVisible: PropTypes.func.isRequired,
            telemetry: PropTypes.func.isRequired,
            closeTodoToast: PropTypes.func,
            leaveTodoToast: PropTypes.func.isRequired,
        }).isRequired,
    };

    constructor(props) {
        super(props);

        this.state = {
            list: props.rhsState || MyListName,
            view: ActiveViewName,
            addTodo: false,
        };
    }

    openList(listName) {
        const nextList = listName || MyListName;
        this.setState({
            list: nextList,
            view: ActiveViewName,
        });
    }

    openView(view) {
        this.setState({view});
        if (view !== ActiveViewName && this.props.actions.fetchHistory) {
            this.props.actions.fetchHistory();
        }
    }

    // Switching the list keeps the current view, so the history of each list can be compared.
    selectList(list) {
        this.setState({list});
    }

    renderViewMenu() {
        const {t} = this.props;
        const views = [
            {name: ActiveViewName, label: t('todo.rhs.view.active')},
            {name: HistoryViewName, label: t('todo.rhs.view.history')},
            {name: DeletedViewName, label: t('todo.rhs.view.deleted')},
        ];
        const current = views.find((v) => v.name === this.state.view) || views[0];
        return (
            <MenuWrapper>
                <button
                    className='todolist-header__dropdown'
                >
                    {current.label}
                    <CompassIcon
                        style={getStyle().todoHeaderIcon}
                        icon='chevron-down'
                    />
                </button>
                <Menu position='right'>
                    {views.map((v) => (
                        <MenuItem
                            key={v.name}
                            action={() => this.openView(v.name)}
                            text={v.label}
                        />
                    ))}
                </Menu>
            </MenuWrapper>
        );
    }

    renderListTabs() {
        const {t} = this.props;
        const lists = [
            {name: MyListName, label: t('todo.rhs.my_todos')},
            {name: InListName, label: t('todo.sidebar.incoming_todos')},
            {name: OutListName, label: t('todo.rhs.sent_todos')},
        ];
        return (
            <div className='todolist-tabs todolist-tabs--lists'>
                {lists.map((l) => (
                    <div
                        key={l.name}
                        className={`todolist-tab ${this.state.list === l.name ? 'selected' : ''}`}
                        onClick={() => this.selectList(l.name)}
                    >
                        {l.label}
                    </div>
                ))}
            </div>
        );
    }

    componentDidMount() {
        document.addEventListener('keydown', this.handleKeypress);
        this.props.actions.fetchAllIssueLists();
        if (this.props.actions.fetchHistory) {
            this.props.actions.fetchHistory();
        }
        this.props.actions.ensureConfig();
        this.props.actions.setVisible(true);
    }

    componentWillUnmount() {
        document.removeEventListener('keydown', this.handleKeypress);
        this.props.actions.setVisible(false);
        this.props.actions.leaveTodoToast();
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
        // The form is part of the open tasks, so leave the history first.
        this.setState({view: ActiveViewName});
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
        let todos = [];
        let inboxList = [];

        switch (this.state.list) {
        case InListName:
            todos = this.props.inIssues;
            inboxList = [];
            break;
        case OutListName:
            todos = this.props.outIssues;
            break;
        case MyListName:
        default:
            todos = this.props.myIssues;
            inboxList = (this.props.inIssues || []).filter((issue) => !issue.accepted);
            break;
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
                        {this.renderViewMenu()}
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
                                    {t('todo.rhs.add_todo')}
                                </Button>
                            </div>
                        </OverlayTrigger>
                    </div>
                    {this.renderListTabs()}
                    {this.state.view === ActiveViewName ? (
                        <div>
                            <AddIssue
                                theme={this.props.theme}
                                closeAddBox={this.closeAddBox}
                                currentList={this.state.list}
                            />
                            <ActiveTasks
                                key={this.state.list}
                                todos={todos}
                                inboxList={inboxList}
                                list={this.state.list}
                                theme={this.props.theme}
                                siteURL={this.props.siteURL}
                                actions={this.props.actions}
                            />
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
