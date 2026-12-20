// Keyboard handling for the task title/description inputs (added in this fork).
//
// - Enter inserts a new line (textarea default) in both fields.
// - Ctrl+Enter (or Cmd+Enter on macOS) saves the task.
// - Escape cancels editing.
// - Key presses while an IME is composing (e.g. confirming Japanese input) are ignored.

export const FORM_KEY_ACTION = {
    SUBMIT: 'submit',
    CANCEL: 'cancel',
};

export function isComposing(e) {
    if (!e) {
        return false;
    }
    return Boolean(e.isComposing || e.nativeEvent?.isComposing || e.keyCode === 229);
}

export function getFormKeyAction(e) {
    if (!e || isComposing(e)) {
        return null;
    }
    if (e.key === 'Escape') {
        return FORM_KEY_ACTION.CANCEL;
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        return FORM_KEY_ACTION.SUBMIT;
    }
    return null;
}

export function hasTitle(title) {
    return typeof title === 'string' && title.trim() !== '';
}

export function isMacPlatform(nav) {
    const source = nav || (typeof navigator === 'undefined' ? null : navigator);
    const platform = source?.userAgentData?.platform || source?.platform || '';
    return (/mac|iphone|ipad|ipod/i).test(platform);
}

export function getSubmitKeyLabel(nav) {
    return isMacPlatform(nav) ? '⌘' : 'Ctrl';
}
