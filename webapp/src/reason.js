// Added in this fork: the comment of a help request and the reason for declining a request.

export const REASON_HELP = 'help';
export const REASON_DECLINE = 'decline';

// The longest comment or reason, in characters. The server uses the same value.
export const MAX_REASON_LENGTH = 500;

// getReasonLength counts characters the way the server does: surrounding spaces do not count, and a
// character such as an emoji counts once.
export function getReasonLength(text) {
    return Array.from(String(text || '').trim()).length;
}

// getReasonError tells why the comment or reason cannot be sent: 'missing', 'too_long' or ''.
export function getReasonError(text, required) {
    const length = getReasonLength(text);
    if (required && length === 0) {
        return 'missing';
    }
    return length > MAX_REASON_LENGTH ? 'too_long' : '';
}
