import {cancelPending, flushPending, schedulePending} from './pending_close';

describe('pending_close', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('runs the action once the time to undo is over', () => {
        const run = jest.fn();
        schedulePending('a', run, 5000);
        jest.advanceTimersByTime(4999);
        expect(run).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(run).toHaveBeenCalledTimes(1);
    });

    test('does not run an undone action', () => {
        const run = jest.fn();
        schedulePending('a', run, 5000);
        expect(cancelPending('a')).toBe(true);
        jest.advanceTimersByTime(5000);
        expect(run).not.toHaveBeenCalled();
    });

    test('runs the action at once, and only once, when flushed', () => {
        const run = jest.fn();
        schedulePending('a', run, 5000);
        expect(flushPending('a')).toBe(true);
        expect(flushPending('a')).toBe(false);
        jest.advanceTimersByTime(5000);
        expect(run).toHaveBeenCalledTimes(1);
    });

    test('runs every waiting action when the page is left', () => {
        const first = jest.fn();
        const second = jest.fn();
        schedulePending('a', first, 5000);
        schedulePending('b', second, 5000);
        window.dispatchEvent(new Event('pagehide'));
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);
    });
});
