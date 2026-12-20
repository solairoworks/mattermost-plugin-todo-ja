import {numberInputText, parseNumberInput, toBool, toLanguage} from './setting_values';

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
