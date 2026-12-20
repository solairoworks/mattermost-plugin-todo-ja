import {getCardRelation, getCardTasks, isChanged, RELATION_NONE, RELATION_OWN, RELATION_PAIR} from './card_utils';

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
            {key: 'task-0', todo: 't', description: 'd', requester: 'a', assignee: 'b', postPermalink: 'p'},
        ]);
    });

    it('fills missing values of old posts', () => {
        expect(getCardTasks({todo: 't'}, null)).toEqual([
            {key: 'task-0', todo: 't', description: '', requester: '', assignee: '', postPermalink: ''},
        ]);
        expect(getCardTasks(null, 'accepted')).toEqual([
            {key: 'task-0', todo: '', description: '', requester: '', assignee: '', postPermalink: ''},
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
