import {getAddedToast} from './bulk_assign';

const t = (id, values) => (values ? `${id}${JSON.stringify(values)}` : id);
const me = {username: 'me'};
const ann = {username: 'ann', first_name: 'Ann', last_name: 'Lee'};
const bob = {username: 'bob'};

const toastFor = (assignees, results, currentList = 'my') => getAddedToast({
    results,
    assignees,
    currentUsername: 'me',
    currentList,
    teammateNameDisplay: 'full_name',
    t,
});

const added = (username) => ({username, status: 'added'});

describe('getAddedToast for one task', () => {
    it('says nothing when the task shows up in the list on screen', () => {
        expect(toastFor([], [added('')])).toBeNull();
        expect(toastFor([me], [added('me')])).toBeNull();
        expect(toastFor([ann], [added('ann')], 'out')).toBeNull();
    });

    it('says which list the task went to', () => {
        expect(toastFor([ann], [added('ann')]).message).toBe('todo.toast.added_to_sent');
        expect(toastFor([], [added('')], 'in').message).toBe('todo.toast.added_to_my');
    });

    it('does not claim that a refused task was added', () => {
        const toast = toastFor([ann], [{username: 'ann', status: 'blocked'}]);
        expect(toast.persist).toBe(true);
        expect(toast.message).toBe('todo.toast.blocked{"names":"todo.post.person{\\"name\\":\\"Ann Lee\\"}"}');
    });
});

describe('getAddedToast for several people', () => {
    it('counts the added tasks', () => {
        const toast = toastFor([ann, bob], [added('ann'), added('bob')], 'out');
        expect(toast.message).toBe('todo.toast.added_count{"count":2}');
        expect(toast.persist).toBeUndefined();
    });

    it('names those who did not get the task', () => {
        const toast = toastFor([ann, bob, me], [{username: 'ann', status: 'blocked'}, {username: 'bob', status: 'failed'}, added('me')]);
        expect(toast.persist).toBe(true);
        expect(toast.message).toContain('todo.toast.bulk_partial{"total":3,"added":1}');
        expect(toast.message).toContain('Ann Lee');
        expect(toast.message).toContain('todo.toast.failed');
        expect(toast.message).toContain('bob');
    });
});
