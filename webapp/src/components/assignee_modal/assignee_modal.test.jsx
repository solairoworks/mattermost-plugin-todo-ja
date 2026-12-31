// Added in this fork: tests for choosing the team in the assignee popup.

import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {Provider} from 'react-redux';
import {applyMiddleware, combineReducers, createStore} from 'redux';

import {Client4} from 'mattermost-redux/client';

import manifest from '../../manifest';
import reducer from '../../reducer';
import {openAssigneeModal, setAssignees, setEditingTodo} from '../../actions';
import {getAssignees} from '../../selectors';

import AssigneeModal from './index';

jest.mock('../../i18n', () => ({
    t: (key) => key,
    useTranslate: () => (key) => key,
}));

const thunk = ({dispatch, getState}) => (next) => (action) => (typeof action === 'function' ? action(dispatch, getState) : next(action));

const team = (id, props) => ({id, display_name: id, delete_at: 0, allow_open_invite: true, ...props});
const user = (username) => ({id: `id_${username}`, username, delete_at: 0});

const entities = {
    general: {config: {}},
    preferences: {myPreferences: {}},
    teams: {
        currentTeamId: 'home',
        teams: {home: team('home'), second: team('second')},
        myMembers: {home: {}, second: {}},
    },
    users: {currentUserId: 'id_me', profiles: {id_me: user('me')}},
};

const taskCounts = {
    counts: {
        id_home_member: {total: 3, pending: 1, ranks: {A: 1, '': 2}, due: {expired: 1, default: 2}},
        id_second_member: {total: 0, pending: 0, ranks: {}, due: {}},
    },
};

describe('the assignee popup', () => {
    let store;
    let container;
    let root;

    const requests = (path) => global.fetch.mock.calls.filter(([url]) => url.includes(path));
    const teamInput = () => container.querySelector('#todo-assignee-team');
    const input = () => container.querySelector('#todo-assignee-input');
    const button = (label) => [...container.querySelectorAll('button')].find((item) => item.textContent === label);
    const click = (element) => act(async () => element.click());
    const options = () => [...container.querySelectorAll('[role="option"]')];
    const labels = () => options().map((option) => option.textContent);

    // Opens the list of a selector and returns its options.
    const openList = async (element) => {
        await act(async () => {
            element.focus();
            element.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
        });
        return options();
    };
    const pickFrom = async (element, name) => click((await openList(element)).find((option) => option.textContent.includes(name)));
    const candidates = () => openList(input());
    const pick = (name) => pickFrom(input(), name);
    const chooseTeam = (name) => pickFrom(teamInput(), name);
    const shownTeam = () => container.querySelector('.todo-team-selector').textContent;

    const open = async () => {
        await act(async () => {
            store.dispatch(openAssigneeModal());
        });
    };

    beforeEach(async () => {
        global.IS_REACT_ACT_ENVIRONMENT = true;
        jest.spyOn(Client4, 'autocompleteUsers').mockImplementation(async (term, teamId) => ({users: [user(`${teamId}_member`)]}));
        jest.spyOn(Client4, 'getTeams').mockImplementation(async () => ({
            teams: [team('home'), team('outside'), team('hidden', {allow_open_invite: false})],
            total_count: 3,
        }));
        global.fetch = jest.fn(async (url) => ({ok: true, json: async () => (url.endsWith('/task_counts') ? taskCounts : [user('outside_member')])}));

        store = createStore(combineReducers({
            entities: (state = entities) => state,
            [`plugins-${manifest.id}`]: reducer,
        }), applyMiddleware(thunk));
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
        await act(async () => root.render(
            <Provider store={store}>
                <AssigneeModal theme={{centerChannelColor: '#000000', centerChannelBg: '#ffffff', buttonBg: '#0000ff'}}/>
            </Provider>,
        ));
    });

    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        jest.restoreAllMocks();
    });

    it('starts with the current team and the focus on the search for people', async () => {
        await open();
        expect(shownTeam()).toContain('home');
        expect(document.activeElement).toBe(input());
        await openList(teamInput());
        expect(labels()).toEqual(['home', 'second', 'todo.assignee_modal.teams_show']);
        expect(Client4.getTeams).not.toHaveBeenCalled();
    });

    it('keeps the chosen people when the team changes', async () => {
        await open();
        await pick('home_member');
        await chooseTeam('second');

        expect(options()).toHaveLength(0);
        expect(document.activeElement).toBe(input());
        expect(container.textContent).toContain('home_member');
        const names = (await candidates()).map((option) => option.textContent).join();
        expect(names).toContain('second_member');
        expect(names).not.toContain('home_member');

        await pick('second_member');
        await click(button('todo.assignee_modal.assign'));
        expect(getAssignees(store.getState()).map((item) => item.username)).toEqual(['home_member', 'second_member']);

        await open();
        expect(shownTeam()).toContain('home');
        expect(shownTeam()).not.toContain('second');
    });

    it('adds the public teams the user has not joined and searches them through the plugin', async () => {
        await open();
        await chooseTeam('todo.assignee_modal.teams_show');

        // The list stays open with the teams added, and the chosen team does not change.
        expect(labels()).toEqual(['home', 'second', 'outside']);
        await click(options()[2]);
        expect(shownTeam()).toContain('outside');
        await pick('outside_member');
        expect(requests('/team_users')[0][0]).toContain('/team_users?team_id=outside&term=');
        await click(button('todo.assignee_modal.assign'));
        expect(getAssignees(store.getState()).map((item) => item.username)).toEqual(['outside_member']);
    });

    it('lets the user try again when the teams cannot be loaded', async () => {
        Client4.getTeams.mockRejectedValueOnce(new Error('offline'));
        await open();
        await chooseTeam('todo.assignee_modal.teams_show');
        expect(labels()).toEqual(['home', 'second', 'todo.assignee_modal.teams_error']);
        await click(options()[2]);
        expect(labels()).toContain('outside');
    });

    it('says so when there are no other public teams', async () => {
        Client4.getTeams.mockResolvedValueOnce({teams: [team('home')], total_count: 1});
        await open();
        await chooseTeam('todo.assignee_modal.teams_show');
        expect(labels()).toEqual(['home', 'second', 'todo.assignee_modal.teams_none']);
    });

    it('works the same when changing the assignee of a task', async () => {
        await act(async () => {
            store.dispatch(setAssignees([user('unrelated')]));
            store.dispatch(setEditingTodo('todo1'));
        });
        await open();
        expect(document.activeElement).toBe(input());
        await pick('home_member');
        await chooseTeam('second');
        expect(container.textContent).toContain('home_member');
        await click(button('todo.assignee_modal.assign'));
        expect(JSON.parse(requests('/change_assignment')[0][1].body)).toEqual({id: 'todo1', send_to: 'home_member'});
    });

    it('shows how many tasks the people offered and chosen have, also after changing the team', async () => {
        await open();
        const [, member] = await candidates();
        expect(member.textContent).toContain('todo.task_count.total_pending');
        expect(member.textContent).toContain('todo.task_count.due.expired1');
        expect(member.textContent).not.toContain('todo.task_count.due.default');

        const panel = () => container.querySelector('.todo-task-count-panel');
        expect(panel()).toBeNull();
        await pick('home_member');
        expect(panel().textContent).toContain('todo.task_count.headinghome_membertodo.task_count.count');
        expect(panel().textContent).toContain('A1todo.task_count.no_rank2');
        expect(panel().textContent).toContain('todo.task_count.due.expired1todo.task_count.due.default2');

        await chooseTeam('second');
        await pick('second_member');
        expect(panel().querySelectorAll('.todo-detail')).toHaveLength(2);
    });

    it('still offers the people when the task counts cannot be loaded', async () => {
        global.fetch.mockRejectedValue(new Error('offline'));
        await open();
        await pick('home_member');
        expect(container.textContent).toContain('home_member');
        expect(container.textContent).not.toContain('todo.task_count');
    });
});
