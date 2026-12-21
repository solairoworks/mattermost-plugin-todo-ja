import {getDeleteConfirmMessage, getInternalPath} from './utils';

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

describe('getInternalPath', () => {
    const origin = 'https://chat.example.com';

    test('keeps a path of this site', () => {
        expect(getInternalPath('/team/pl/abc', origin)).toBe('/team/pl/abc');
        expect(getInternalPath('https://chat.example.com/team/pl/abc#x', origin)).toBe('/team/pl/abc#x');
    });

    test('removes the base path of a site under a subpath', () => {
        expect(getInternalPath('/mm/team/pl/abc', origin, '/mm')).toBe('/team/pl/abc');
        expect(getInternalPath('/mm', origin, '/mm/')).toBe('/');
        expect(getInternalPath('/other/team', origin, '/mm')).toBe('');
    });

    test('leaves links to other sites to the browser', () => {
        expect(getInternalPath('https://example.org/a', origin)).toBe('');
        expect(getInternalPath('', origin)).toBe('');
    });
});
