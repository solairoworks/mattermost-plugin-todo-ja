import React from 'react';

import manifest from './manifest';

import Root from './components/root';
import AssigneeModal from './components/assignee_modal';
import ReasonModal from './components/reason';
import SidebarRight from './components/sidebar_right';

import {openAddCard, setShowRHSAction, telemetry, updateConfig, receiveConfig, stopConfigUpdate, fetchAllIssueLists, fetchHistory} from './actions';
import reducer from './reducer';
import PostTypeTodo from './components/post_type_todo';
import TeamSidebar from './components/team_sidebar';
import ChannelHeaderButton from './components/channel_header_button';
import {ADMIN_CONSOLE_SETTINGS} from './components/admin_settings';
import {getPluginServerRoute} from './selectors';
import {setI18nStore, t} from './i18n';

let activityFunc;
let stopRetries;
let lastActivityTime = Number.MAX_SAFE_INTEGER;
const activityTimeout = 60 * 60 * 1000; // 1 hour
const {id: pluginId} = manifest;

export default class Plugin {
    initialize(registry, store) {
        setI18nStore(store);

        const {toggleRHSPlugin, showRHSPlugin} = registry.registerRightHandSidebarComponent(SidebarRight, t('todo.rhs.title'));

        registry.registerReducer(reducer);
        registry.registerRootComponent(Root);
        registry.registerRootComponent(AssigneeModal);
        registry.registerRootComponent(ReasonModal);

        registry.registerBottomTeamSidebarComponent(TeamSidebar);

        registry.registerPostDropdownMenuAction(
            t('todo.post_menu.add'),
            (postID) => {
                telemetry('post_action_click');
                store.dispatch(openAddCard(postID));
                store.dispatch(showRHSPlugin);
            },
        );

        store.dispatch(setShowRHSAction(() => store.dispatch(showRHSPlugin)));
        registry.registerChannelHeaderButtonAction(
            <ChannelHeaderButton/>,
            () => {
                telemetry('channel_header_click');
                store.dispatch(toggleRHSPlugin);
            },
            t('todo.channel_header.title'),
            t('todo.channel_header.tooltip'),
        );

        const iconURL = getPluginServerRoute(store.getState()) + '/public/app-bar-icon.png';
        registry.registerAppBarComponent(
            iconURL,
            () => store.dispatch(toggleRHSPlugin),
            t('todo.channel_header.tooltip'),
        );

        const refresh = () => {
            store.dispatch(fetchAllIssueLists());
            store.dispatch(fetchHistory());
        };
        registry.registerWebSocketEventHandler(`custom_${pluginId}_refresh`, refresh);
        registry.registerReconnectHandler(() => {
            refresh();

            // The settings may have changed while disconnected.
            store.dispatch(updateConfig());
        });

        store.dispatch(fetchAllIssueLists(true));

        // register websocket event to track config changes
        const configUpdate = ({data}) => {
            store.dispatch(receiveConfig(data));
        };

        registry.registerWebSocketEventHandler(`custom_${pluginId}_config_update`, configUpdate);

        store.dispatch(updateConfig());
        stopRetries = () => store.dispatch(stopConfigUpdate());

        activityFunc = () => {
            const now = new Date().getTime();
            if (now - lastActivityTime > activityTimeout) {
                store.dispatch(fetchAllIssueLists(true));
            }
            lastActivityTime = now;
        };

        document.addEventListener('click', activityFunc);

        registry.registerPostTypeComponent('custom_todo', PostTypeTodo);

        // Localized System Console settings (plugin.json text cannot be translated).
        Object.entries(ADMIN_CONSOLE_SETTINGS).forEach(([key, component]) => {
            registry.registerAdminConsoleCustomSetting(key, component, {showTitle: false});
        });
    }

    deinitialize() {
        document.removeEventListener('click', activityFunc);
        if (stopRetries) {
            stopRetries();
        }
    }
}

window.registerPlugin(pluginId, new Plugin());