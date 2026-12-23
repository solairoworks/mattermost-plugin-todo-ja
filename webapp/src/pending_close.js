// Added in this fork: completing and deleting a task wait a few seconds so that they can be undone.
// The waiting actions are kept here, outside the task rows, so that leaving the list or the page
// runs them at once instead of dropping them.

const pending = new Map();

export function cancelPending(id) {
    const item = pending.get(id);
    if (!item) {
        return false;
    }
    clearTimeout(item.timer);
    pending.delete(id);
    return true;
}

// flushPending runs the waiting action of the task now.
export function flushPending(id) {
    const item = pending.get(id);
    if (!cancelPending(id)) {
        return false;
    }
    item.run();
    return true;
}

export function schedulePending(id, run, delay) {
    cancelPending(id);
    const timer = setTimeout(() => flushPending(id), delay);
    pending.set(id, {timer, run});
}

export function flushAllPending() {
    Array.from(pending.keys()).forEach(flushPending);
}

// Reloading or closing the page must not lose what the user did.
if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushAllPending);
}
