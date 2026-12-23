// Added in this fork: tests for the input of comments and reasons.

import {MAX_REASON_LENGTH, getReasonError, getReasonLength} from './reason';

describe('getReasonLength', () => {
    it('counts characters without the surrounding spaces', () => {
        expect(getReasonLength('  abc \n')).toBe(3);
        expect(getReasonLength('あ😀')).toBe(2);
        expect(getReasonLength(null)).toBe(0);
    });
});

describe('getReasonError', () => {
    it('asks for a required text', () => {
        expect(getReasonError(' \n', true)).toBe('missing');
        expect(getReasonError(' \n', false)).toBe('');
        expect(getReasonError('x', true)).toBe('');
    });

    it('rejects a text that is too long', () => {
        expect(getReasonError('😀'.repeat(MAX_REASON_LENGTH), false)).toBe('');
        expect(getReasonError('a'.repeat(MAX_REASON_LENGTH + 1), false)).toBe('too_long');
    });
});
