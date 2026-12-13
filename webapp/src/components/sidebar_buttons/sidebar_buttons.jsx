import React from 'react';
import PropTypes from 'prop-types';
import {Tooltip, OverlayTrigger} from 'react-bootstrap';

import {makeStyleFromTheme, changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {withI18n} from '../../i18n';

class SidebarButtons extends React.PureComponent {
    static propTypes = {
        theme: PropTypes.object.isRequired,
        myIssues: PropTypes.array.isRequired,
        inIssues: PropTypes.array.isRequired,
        outIssues: PropTypes.array.isRequired,
        isRhsVisible: PropTypes.bool.isRequired,
        rhsState: PropTypes.string,
        t: PropTypes.func.isRequired,
        actions: PropTypes.shape({
            openAddCard: PropTypes.func.isRequired,
            showRHSPlugin: PropTypes.func.isRequired,
            updateRhsState: PropTypes.func.isRequired,
            telemetry: PropTypes.func.isRequired,
        }).isRequired,
    };

    openRHS = (rhsState) => {
        this.props.actions.telemetry('team_sidebar_click', {list: rhsState});
        this.props.actions.updateRhsState(rhsState);
        this.props.actions.showRHSPlugin();
    };

    openAddModal = () => {
        this.props.actions.telemetry('team_sidebar_add_click');
        this.props.actions.openAddCard('');
        this.props.actions.showRHSPlugin();
    };

    render() {
        const {theme, myIssues, inIssues, outIssues, t} = this.props;
        const style = getStyle(theme);

        const buttons = [
            {
                id: 'my',
                tooltip: t('todo.sidebar.my_todos'),
                icon: 'fa fa-check-square-o',
                count: myIssues.length,
                onClick: () => this.openRHS('my'),
            },
            {
                id: 'in',
                tooltip: t('todo.sidebar.incoming_todos'),
                icon: 'fa fa-inbox',
                count: inIssues.length,
                onClick: () => this.openRHS('in'),
            },
            {
                id: 'out',
                tooltip: t('todo.sidebar.outgoing_todos'),
                icon: 'fa fa-paper-plane',
                count: outIssues.length,
                onClick: () => this.openRHS('out'),
            },
        ];

        return (
            <div style={style.container}>
                {buttons.map((btn) => (
                    <OverlayTrigger
                        key={btn.id}
                        placement='right'
                        overlay={(
                            <Tooltip id={`todo-sidebar-tooltip-${btn.id}`}>
                                {btn.tooltip}
                            </Tooltip>
                        )}
                    >
                        <button
                            type='button'
                            style={style.button}
                            onClick={btn.onClick}
                        >
                            <i className={btn.icon}/>
                            <span style={style.count}>{btn.count}</span>
                        </button>
                    </OverlayTrigger>
                ))}
                <OverlayTrigger
                    placement='right'
                    overlay={(
                        <Tooltip id='todo-sidebar-tooltip-add'>
                            {t('todo.rhs.add_todo')}
                        </Tooltip>
                    )}
                >
                    <button
                        type='button'
                        style={style.button}
                        onClick={this.openAddModal}
                    >
                        <i className='fa fa-plus'/>
                    </button>
                </OverlayTrigger>
            </div>
        );
    }
}

const getStyle = makeStyleFromTheme((theme) => {
    return {
        container: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '8px 0',
            gap: '6px',
            borderTop: `1px solid ${changeOpacity(theme.sidebarText, 0.16)}`,
        },
        button: {
            background: 'transparent',
            border: 'none',
            color: changeOpacity(theme.sidebarText, 0.72),
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            fontSize: '13px',
            padding: '4px 8px',
            borderRadius: '4px',
            width: '100%',
        },
        count: {
            fontSize: '12px',
            fontWeight: 600,
        },
    };
});

export default withI18n(SidebarButtons);