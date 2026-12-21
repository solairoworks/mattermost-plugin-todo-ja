import {getDeleteConfirmMessage} from './utils';

const t = (key, values) => (values ? `${key}:${values.user}` : key);

describe('getDeleteConfirmMessage', () => {
    test('names the requester of a received task', () => {
        expect(getDeleteConfirmMessage(t, {isReceivedTask: true, isSentTask: false, requesterName: 'Alice'})).toBe('todo.confirm.delete.message_received:Alice');
    });

    test('warns that the assignee is notified for a sent task', () => {
        expect(getDeleteConfirmMessage(t, {isReceivedTask: false, isSentTask: true, requesterName: ''})).toBe('todo.confirm.delete.message_sent');
    });

    test('uses the plain message for an own task', () => {
        expect(getDeleteConfirmMessage(t, {isReceivedTask: false, isSentTask: false, requesterName: ''})).toBe('todo.confirm.delete.message');
    });
});
