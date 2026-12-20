import {FORM_KEY_ACTION, getFormKeyAction, getSubmitKeyLabel, hasTitle, isComposing} from './form_keys';

describe('form_keys', () => {
    test('plain Enter does nothing (new line)', () => {
        expect(getFormKeyAction({key: 'Enter'})).toBeNull();
        expect(getFormKeyAction({key: 'Enter', shiftKey: true})).toBeNull();
    });

    test('Ctrl+Enter and Cmd+Enter submit', () => {
        expect(getFormKeyAction({key: 'Enter', ctrlKey: true})).toBe(FORM_KEY_ACTION.SUBMIT);
        expect(getFormKeyAction({key: 'Enter', metaKey: true})).toBe(FORM_KEY_ACTION.SUBMIT);
    });

    test('Escape cancels', () => {
        expect(getFormKeyAction({key: 'Escape'})).toBe(FORM_KEY_ACTION.CANCEL);
    });

    test('keys during IME composition are ignored', () => {
        expect(isComposing({nativeEvent: {isComposing: true}})).toBe(true);
        expect(isComposing({keyCode: 229})).toBe(true);
        expect(getFormKeyAction({key: 'Enter', ctrlKey: true, nativeEvent: {isComposing: true}})).toBeNull();
        expect(getFormKeyAction({key: 'Escape', keyCode: 229})).toBeNull();
    });

    test('hasTitle ignores whitespace', () => {
        expect(hasTitle('task')).toBe(true);
        expect(hasTitle('  \n ')).toBe(false);
        expect(hasTitle('')).toBe(false);
        expect(hasTitle(null)).toBe(false);
    });

    test('submit key label depends on platform', () => {
        expect(getSubmitKeyLabel({platform: 'MacIntel'})).toBe('⌘');
        expect(getSubmitKeyLabel({userAgentData: {platform: 'macOS'}})).toBe('⌘');
        expect(getSubmitKeyLabel({platform: 'Win32'})).toBe('Ctrl');
        expect(getSubmitKeyLabel({})).toBe('Ctrl');
    });
});
