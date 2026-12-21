// Added in this fork: value helpers for the localized System Console settings.

import {ALL_RANKS, normalizeDueTimeShortcuts} from '../../task_meta';
import {DEFAULT_DUE_COLORS, DUE_BANDS} from '../../task_dates';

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

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

// parseRankSettings reads the value of the rank setting. It is stored as a JSON string
// ({"enabled": ["S", "A"], "colors": {"S": "#ff0000"}}), but an object is accepted too. Broken or
// missing values give no ranks and no colors.
export function parseRankSettings(value) {
    let data = value;
    if (typeof value === 'string') {
        try {
            data = JSON.parse(value);
        } catch (e) {
            data = null;
        }
    }
    if (!data || typeof data !== 'object') {
        return {enabled: [], colors: {}};
    }

    const enabledList = Array.isArray(data.enabled) ? data.enabled : [];
    const colorMap = data.colors && typeof data.colors === 'object' ? data.colors : {};

    const enabled = ALL_RANKS.filter((rank) => enabledList.includes(rank));
    const colors = {};
    ALL_RANKS.forEach((rank) => {
        if (typeof colorMap[rank] === 'string' && COLOR_PATTERN.test(colorMap[rank])) {
            colors[rank] = colorMap[rank].toLowerCase();
        }
    });
    return {enabled, colors};
}

// serializeRankSettings turns the rank setting into the stored JSON string.
export function serializeRankSettings(settings) {
    return JSON.stringify({enabled: settings.enabled, colors: settings.colors});
}

// toggleRank enables or disables a rank, keeping the canonical order. The color is kept so that
// enabling the rank again restores it.
export function toggleRank(settings, rank, enabled) {
    const set = new Set(settings.enabled);
    if (enabled) {
        set.add(rank);
    } else {
        set.delete(rank);
    }
    return {...settings, enabled: ALL_RANKS.filter((r) => set.has(r))};
}

// setRankColor sets the color of a rank; an empty color removes it.
export function setRankColor(settings, rank, color) {
    const colors = {...settings.colors};
    if (color) {
        colors[rank] = color.toLowerCase();
    } else {
        delete colors[rank];
    }
    return {...settings, colors};
}

const DUE_COLOR_FIELDS = ['color', 'background'];

// parseDueColorSettings reads the value of the due date label color setting. It is stored as a
// JSON string ({"expired": {"color": "#ff0000", "background": "#ffeeee"}}), but an object is
// accepted too. Only the colors that differ from the defaults are kept. Broken or missing values
// give no custom colors.
export function parseDueColorSettings(value) {
    let data = value;
    if (typeof value === 'string') {
        try {
            data = JSON.parse(value);
        } catch (e) {
            data = null;
        }
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return {};
    }

    const settings = {};
    DUE_BANDS.forEach((band) => {
        const own = data[band];
        if (!own || typeof own !== 'object') {
            return;
        }
        DUE_COLOR_FIELDS.forEach((field) => {
            const color = typeof own[field] === 'string' ? own[field].toLowerCase() : '';
            if (COLOR_PATTERN.test(color) && color !== DEFAULT_DUE_COLORS[band][field]) {
                settings[band] = {...settings[band], [field]: color};
            }
        });
    });
    return settings;
}

// serializeDueColorSettings turns the setting into the stored JSON string; no custom colors give
// an empty string.
export function serializeDueColorSettings(settings) {
    return Object.keys(settings).length === 0 ? '' : JSON.stringify(settings);
}

// getDueColor returns the color in use for a band: the custom one or the default. field is
// 'color' (text) or 'background'.
export function getDueColor(settings, band, field) {
    return (settings[band] && settings[band][field]) || DEFAULT_DUE_COLORS[band][field];
}

// setDueColor sets one color of a band. A color equal to the default is not stored.
export function setDueColor(settings, band, field, color) {
    const next = {...settings};
    const own = {...next[band]};
    const lower = String(color || '').toLowerCase();
    if (COLOR_PATTERN.test(lower) && lower !== DEFAULT_DUE_COLORS[band][field]) {
        own[field] = lower;
    } else {
        delete own[field];
    }

    if (Object.keys(own).length === 0) {
        delete next[band];
    } else {
        next[band] = own;
    }
    return next;
}

// parseDueTimeShortcuts reads the value of the due time shortcut setting: a JSON string of three
// times (["09:00", "12:00", ""]), but a list is accepted too. An empty slot has no button. A
// missing or broken value gives the defaults, like on the server.
export function parseDueTimeShortcuts(value) {
    let data = value;
    if (typeof value === 'string') {
        try {
            data = value.trim() === '' ? null : JSON.parse(value);
        } catch (e) {
            data = null;
        }
    }
    return normalizeDueTimeShortcuts(data);
}

// serializeDueTimeShortcuts turns the three slots into the stored JSON string.
export function serializeDueTimeShortcuts(times) {
    return JSON.stringify(normalizeDueTimeShortcuts(times));
}

// setDueTimeShortcut sets the time of one slot; an empty time removes its button.
export function setDueTimeShortcut(times, index, time) {
    const next = normalizeDueTimeShortcuts(times);
    next[index] = String(time || '').slice(0, 5);
    return normalizeDueTimeShortcuts(next);
}
