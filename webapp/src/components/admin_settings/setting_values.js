// Added in this fork: value helpers for the localized System Console settings.

import {ALL_RANKS} from '../../task_meta';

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
