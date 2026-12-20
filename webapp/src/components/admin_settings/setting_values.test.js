import {numberInputText, parseNumberInput, parseRankSettings, serializeRankSettings, setRankColor, toBool, toggleRank, toLanguage} from './setting_values';

describe('admin setting values', () => {
    test('toBool', () => {
        expect(toBool(true)).toBe(true);
        expect(toBool('true')).toBe(true);
        expect(toBool(false)).toBe(false);
        expect(toBool(null)).toBe(false);
        expect(toBool()).toBe(false);
    });

    test('toLanguage falls back to English', () => {
        expect(toLanguage('ja')).toBe('ja');
        expect(toLanguage('en')).toBe('en');
        expect(toLanguage('fr')).toBe('en');
        expect(toLanguage()).toBe('en');
    });

    test('parseNumberInput', () => {
        expect(parseNumberInput('30')).toBe(30);
        expect(parseNumberInput(' 0 ')).toBe(0);
        expect(parseNumberInput('')).toBe('');
        expect(parseNumberInput('abc')).toBe('abc');
    });

    test('numberInputText', () => {
        expect(numberInputText(30)).toBe('30');
        expect(numberInputText('15')).toBe('15');
        expect(numberInputText(null)).toBe('');
        expect(numberInputText()).toBe('');
    });
});

describe('rank settings', () => {
    test('parseRankSettings reads the stored JSON string', () => {
        const value = '{"enabled":["A","S","H"],"colors":{"S":"#FF0000","A":"red"}}';
        expect(parseRankSettings(value)).toEqual({enabled: ['S', 'A'], colors: {S: '#ff0000'}});
    });

    test('parseRankSettings accepts an object', () => {
        expect(parseRankSettings({enabled: ['B'], colors: {}})).toEqual({enabled: ['B'], colors: {}});
    });

    test('parseRankSettings gives nothing for broken or missing values', () => {
        const empty = {enabled: [], colors: {}};
        expect(parseRankSettings('')).toEqual(empty);
        expect(parseRankSettings('not json')).toEqual(empty);
        expect(parseRankSettings(null)).toEqual(empty);
        expect(parseRankSettings()).toEqual(empty);
        expect(parseRankSettings('{"enabled":"S"}')).toEqual(empty);
    });

    test('toggleRank keeps the canonical order and the color', () => {
        let settings = {enabled: ['A'], colors: {S: '#ff0000'}};
        settings = toggleRank(settings, 'S', true);
        expect(settings.enabled).toEqual(['S', 'A']);
        settings = toggleRank(settings, 'S', false);
        expect(settings.enabled).toEqual(['A']);
        expect(settings.colors).toEqual({S: '#ff0000'});
    });

    test('setRankColor sets and removes a color', () => {
        let settings = setRankColor({enabled: [], colors: {}}, 'S', '#00FF00');
        expect(settings.colors).toEqual({S: '#00ff00'});
        settings = setRankColor(settings, 'S', '');
        expect(settings.colors).toEqual({});
    });

    test('serializeRankSettings round-trips', () => {
        const settings = {enabled: ['S', 'A'], colors: {S: '#ff0000'}};
        expect(parseRankSettings(serializeRankSettings(settings))).toEqual(settings);
    });
});
