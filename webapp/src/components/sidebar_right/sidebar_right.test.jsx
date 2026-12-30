import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {Provider} from 'react-redux';
import {applyMiddleware, combineReducers, createStore} from 'redux';

import manifest from '../../manifest';
import reducer from '../../reducer';
import {closeIssue, openTodoToast, bump} from '../../actions';
import {flushPending, schedulePending} from '../../pending_close';

import SidebarRight from './index';

jest.mock('../../i18n', () => ({
    t: (key) => key,
    useTranslate: () => (key) => key,
    withI18n: (Component) => (props) => (
        <Component
            {...props}
            t={(key) => key}
        />
    ),
}));

// Mattermost provides its own version at run time; the npm one does not support React 19.
jest.mock('react-bootstrap', () => ({OverlayTrigger: ({children}) => children, Tooltip: () => null}));
jest.mock('../add_issue', () => () => null);
jest.mock('../todo_history', () => ({__esModule: true, default: () => null, HistoryViewName: 'history', DeletedViewName: 'deleted'}));
jest.mock('./active_tasks', () => () => null);

const thunk = ({dispatch, getState}) => (next) => (action) => (typeof action === 'function' ? action(dispatch, getState) : next(action));

describe('the toast of the sidebar', () => {
    let store;
    let container;
    let root;
    let failing;

    const open = async () => {
        root = createRoot(container);
        await act(async () => root.render(
            <Provider store={store}>
                <SidebarRight theme={{}}/>
            </Provider>,
        ));
    };
    const close = () => act(async () => root.unmount());
    const dispatch = (action) => act(async () => {
        await store.dispatch(action);
    });
    const advance = (ms) => act(async () => {
        jest.advanceTimersByTime(ms);
    });
    const shown = () => {
        const element = container.querySelector('.TodoToast__message');
        return element && element.textContent;
    };

    beforeEach(async () => {
        global.IS_REACT_ACT_ENVIRONMENT = true;
        jest.useFakeTimers();
        failing = '';
        global.fetch = jest.fn(async (url) => ({
            ok: !failing || !url.endsWith(failing),
            status: 500,
            json: async () => ({hide_team_sidebar: false}),
        }));
        store = createStore(combineReducers({
            entities: (state = {general: {config: {}}, users: {currentUserId: '', profiles: {}}}) => state,
            [`plugins-${manifest.id}`]: reducer,
        }), applyMiddleware(thunk));
        container = document.createElement('div');
        document.body.appendChild(container);
        await open();
    });

    afterEach(async () => {
        await close();
        container.remove();
        jest.useRealTimers();
        delete global.fetch;
    });

    test('is not shown again after its time is over', async () => {
        await dispatch(openTodoToast({message: 'done'}));
        expect(shown()).toBe('done');
        await advance(5000);
        expect(shown()).toBeNull();
        await close();
        await open();
        expect(shown()).toBeNull();
    });

    test('is not shown again when the sidebar is closed meanwhile', async () => {
        await dispatch(openTodoToast({message: 'done'}));
        await close();
        await open();
        expect(shown()).toBeNull();
    });

    test.each(['.TodoToast__undo', '.TodoToast__close'])('is not shown again after pressing %s', async (button) => {
        const undo = jest.fn();
        await dispatch(openTodoToast({message: 'done', undo}));
        await act(async () => container.querySelector(button).click());
        expect(undo).toHaveBeenCalledTimes(button === '.TodoToast__undo' ? 1 : 0);
        await close();
        await open();
        expect(shown()).toBeNull();
    });

    test('is not shown later when the action ends after the sidebar was closed', async () => {
        await close();
        await dispatch(openTodoToast({message: 'done'}));
        await open();
        expect(shown()).toBeNull();
    });

    test('is kept when it has to be closed by the user', async () => {
        await dispatch(openTodoToast({message: '3 of 4', persist: true}));
        await advance(60000);
        await close();
        await open();
        expect(shown()).toBe('3 of 4');
        await act(async () => container.querySelector('.TodoToast__close').click());
        await close();
        await open();
        expect(shown()).toBeNull();
    });

    test('is kept when it tells about a failure, until it was shown long enough', async () => {
        failing = '/bump';
        await dispatch(bump('a'));
        await close();
        await open();
        expect(shown()).toBe('todo.error.bump');
        await advance(5000);
        await close();
        await open();
        expect(shown()).toBeNull();
    });

    test('tells about a completion that failed after the sidebar was closed', async () => {
        const failed = () => {
            failing = '/bump';
            return store.dispatch(bump('a'));
        };
        global.fetch.mockImplementation(async (url) => ({
            ok: !failing || !url.endsWith(failing),
            status: 500,
            json: async () => ({hide_team_sidebar: false, my: [{id: 'a'}], in: [], out: []}),
        }));
        await close();
        await open();
        const undo = jest.fn();
        schedulePending('a', () => store.dispatch(closeIssue('a', failed, undo)), 5000);
        await dispatch(openTodoToast({message: 'done', undo}));
        await close();
        await act(async () => flushPending('a'));
        await open();
        expect(shown()).toBe('todo.error.bump');
    });
});
