// Added in this fork: value helpers for the localized System Console settings.

export const LANGUAGE_OPTIONS = ['en', 'ja'];
export const DEFAULT_LANGUAGE = 'en';

export function toBool(value) {
    return value === true || value === 'true';
}

export function toLanguage(value) {
    return LANGUAGE_OPTIONS.includes(value) ? value : DEFAULT_LANGUAGE;
}

// The server accepts both numbers and numeric strings, so keep non-numeric input as
// typed and let the server-side validation report it on save.
export function parseNumberInput(text) {
    const trimmed = text.trim();
    if (trimmed === '') {
        return '';
    }
    if ((/^-?\d+$/).test(trimmed)) {
        return Number(trimmed);
    }
    return text;
}

export function numberInputText(value) {
    if (value === null || typeof value === 'undefined') {
        return '';
    }
    return String(value);
}
