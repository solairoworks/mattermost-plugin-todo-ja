import {buildReassignPrefill, getCardRelation, getCardTasks, isChanged, RELATION_NONE, RELATION_OWN, RELATION_PAIR} from './card_utils';

const NO_META = {dueDate: '', dueTime: '', rank: ''};

describe('getCardRelation', () => {
    it('hides the row for old posts', () => {
        expect(getCardRelation(null, null)).toBe(RELATION_NONE);
        expect(getCardRelation('', '')).toBe(RELATION_NONE);
    });

    it('shows an own todo', () => {
        expect(getCardRelation('alice', '')).toBe(RELATION_OWN);
        expect(getCardRelation('alice', 'alice')).toBe(RELATION_OWN);
    });

    it('shows requester and assignee', () => {
        expect(getCardRelation('alice', 'bob')).toBe(RELATION_PAIR);
    });
});

describe('getCardTasks', () => {
    it('returns the single todo of a card', () => {
        expect(getCardTasks({todo: 't', description: 'd', requester: 'a', assignee: 'b', postPermalink: 'p', issueID: 'x'}, 'request')).toEqual([
            {key: 'task-0', taskId: '', todo: 't', description: 'd', requester: 'a', assignee: 'b', assignees: [], postPermalink: 'p', comment: '', declineReason: '', meta: NO_META},
        ]);
    });

    it('fills missing values of old posts', () => {
        expect(getCardTasks({todo: 't'}, null)).toEqual([
            {key: 'task-0', taskId: '', todo: 't', description: '', requester: '', assignee: '', assignees: [], postPermalink: '', comment: '', declineReason: '', meta: NO_META},
        ]);
        expect(getCardTasks(null, 'accepted')).toEqual([
            {key: 'task-0', taskId: '', todo: '', description: '', requester: '', assignee: '', assignees: [], postPermalink: '', comment: '', declineReason: '', meta: NO_META},
        ]);
    });

    it('returns the todos of a reminder', () => {
        const tasks = getCardTasks({tasks: [{todo: 'a', requester: 'me'}, null, {todo: 'b', description: 'd'}]}, 'reminder');
        expect(tasks.length).toBe(2);
        expect(tasks[0].todo).toBe('a');
        expect(tasks[1].todo).toBe('b');
        expect(tasks[1].key).toBe('task-1');
        expect(tasks[1].description).toBe('d');
    });

    it('reads the due date and rank of a card and of each reminder task', () => {
        const meta = {dueDate: '2026-12-25', dueTime: '18:00', rank: 'S'};
        expect(getCardTasks({todo: 't', dueDate: '2026-12-25', dueTime: '18:00', rank: 'S'}, 'request')[0].meta).toEqual(meta);

        const tasks = getCardTasks({tasks: [{todo: 'a', due_date: '2026-12-25', due_time: '18:00', rank: 'S'}, {todo: 'b'}]}, 'reminder');
        expect(tasks[0].meta).toEqual(meta);
        expect(tasks[1].meta).toEqual(NO_META);
    });

    it('reads the task ID of a card and of each reminder task', () => {
        expect(getCardTasks({todo: 't', number: 128}, 'request')[0].taskId).toBe('T-128');

        const tasks = getCardTasks({tasks: [{todo: 'a', number: 1}, {todo: 'b'}]}, 'reminder');
        expect(tasks[0].taskId).toBe('T-1');
        expect(tasks[1].taskId).toBe('');
    });

    it('reads the receivers of a task sent to several people', () => {
        const card = {todo: 't', assignees: [{username: 'ann', number: 1}, {username: 'bob'}, null, {number: 3}]};
        expect(getCardTasks(card, 'request')[0].assignees).toEqual([{username: 'ann', taskId: 'T-1'}, {username: 'bob', taskId: ''}]);
    });

    it('reads the help comment and the decline reason', () => {
        expect(getCardTasks({todo: 't', comment: 'c'}, 'help')[0].comment).toBe('c');
        expect(getCardTasks({todo: 't', declineReason: 'r'}, 'declined')[0].declineReason).toBe('r');
    });

    it('returns no todo for a broken reminder', () => {
        expect(getCardTasks({tasks: 'x'}, 'reminder')).toEqual([]);
    });
});

describe('isChanged', () => {
    it('detects an edited value', () => {
        expect(isChanged('old', 'new')).toBe(true);
        expect(isChanged('same', 'same')).toBe(false);
        expect(isChanged('', 'new')).toBe(false);
    });
});

describe('buildReassignPrefill', () => {
    const task = {
        todo: 'Write report',
        description: 'details',
        postPermalink: 'http://x/pl/1',
        meta: {dueDate: '2026-12-27', dueTime: '18:00', rank: 'S'},
    };

    it('copies the task and keeps an enabled rank', () => {
        expect(buildReassignPrefill(task, [{rank: 'S'}])).toEqual({
            message: 'Write report',
            description: 'details',
            postPermalink: 'http://x/pl/1',
            meta: {dueDate: '2026-12-27', dueTime: '18:00', rank: 'S'},
        });
    });

    it('drops a rank that is no longer enabled', () => {
        expect(buildReassignPrefill(task, [{rank: 'A'}]).meta.rank).toBe('');
        expect(buildReassignPrefill(task, null).meta.rank).toBe('');
    });
});
