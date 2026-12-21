import {formatHolidayText, getDueColor, numberInputText, parseBusinessCalendar, parseDueColorSettings, parseDueDateShortcuts, parseDueTimeShortcuts, parseHolidayText, parseNumberInput, parseRankSettings, serializeBusinessCalendar, serializeDueColorSettings, serializeDueDateShortcuts, serializeDueTimeShortcuts, serializeRankSettings, setDueColor, setDueTimeShortcut, setRankColor, toBool, toggleDueDateShortcut, toggleRank, toLanguage} from './setting_values';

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

describe('due date label color setting', () => {
    it('reads the stored JSON string and keeps only colors that differ from the defaults', () => {
        const value = '{"today":{"color":"#112233","background":"#ffe6d5"},"expired":{"color":"#C62828"},"soon":{"color":"#000000"}}';
        expect(parseDueColorSettings(value)).toEqual({today: {color: '#112233'}});
    });

    it('accepts an object', () => {
        expect(parseDueColorSettings({default: {background: '#abcdef'}})).toEqual({default: {background: '#abcdef'}});
    });

    it('gives no custom colors for broken or missing values', () => {
        expect(parseDueColorSettings('')).toEqual({});
        expect(parseDueColorSettings('not json')).toEqual({});
        expect(parseDueColorSettings(null)).toEqual({});
        expect(parseDueColorSettings('[1]')).toEqual({});
        expect(parseDueColorSettings('{"today":{"color":"red"}}')).toEqual({});
    });

    it('serializes to an empty string without custom colors and round-trips otherwise', () => {
        expect(serializeDueColorSettings({})).toBe('');
        const settings = {tomorrow: {color: '#010203', background: '#040506'}};
        expect(parseDueColorSettings(serializeDueColorSettings(settings))).toEqual(settings);
    });

    it('uses the default color until one is set', () => {
        expect(getDueColor({}, 'today', 'color')).toBe('#c2410c');
        expect(getDueColor({today: {color: '#000000'}}, 'today', 'color')).toBe('#000000');
        expect(getDueColor({today: {color: '#000000'}}, 'today', 'background')).toBe('#ffe6d5');
    });

    it('sets a color, lower-cases it and drops it again when it equals the default', () => {
        let settings = setDueColor({}, 'today', 'color', '#ABCDEF');
        expect(settings).toEqual({today: {color: '#abcdef'}});
        settings = setDueColor(settings, 'today', 'background', '#000000');
        expect(settings).toEqual({today: {color: '#abcdef', background: '#000000'}});
        settings = setDueColor(settings, 'today', 'color', '#c2410c');
        expect(settings).toEqual({today: {background: '#000000'}});
        settings = setDueColor(settings, 'today', 'background', '#ffe6d5');
        expect(settings).toEqual({});
    });

    it('ignores an invalid color', () => {
        expect(setDueColor({today: {color: '#000000'}}, 'today', 'color', 'nope')).toEqual({});
    });
});

describe('due time shortcut setting', () => {
    test('missing or broken values give the defaults', () => {
        const defaults = ['09:00', '12:00', '15:00', '18:00'];
        expect(parseDueTimeShortcuts()).toEqual(defaults);
        expect(parseDueTimeShortcuts(null)).toEqual(defaults);
        expect(parseDueTimeShortcuts('')).toEqual(defaults);
        expect(parseDueTimeShortcuts('not json')).toEqual(defaults);
        expect(parseDueTimeShortcuts('42')).toEqual(defaults);
        expect(parseDueTimeShortcuts('{"a":1}')).toEqual(defaults);
    });

    test('stored string and list are both read, invalid slots are emptied', () => {
        expect(parseDueTimeShortcuts('["08:30","","17:45","19:00"]')).toEqual(['08:30', '', '17:45', '19:00']);
        expect(parseDueTimeShortcuts(['9:00', '24:00', '10:00', '11:00', '12:00'])).toEqual(['', '', '10:00', '11:00']);
        expect(parseDueTimeShortcuts('["07:00"]')).toEqual(['07:00', '', '', '']);
    });

    test('set and serialize', () => {
        const times = setDueTimeShortcut(['09:00', '12:00', '15:00', '18:00'], 1, '13:15');
        expect(times).toEqual(['09:00', '13:15', '15:00', '18:00']);
        expect(setDueTimeShortcut(times, 2, '')).toEqual(['09:00', '13:15', '', '18:00']);
        expect(setDueTimeShortcut(times, 0, '06:05:00')).toEqual(['06:05', '13:15', '15:00', '18:00']);
        expect(serializeDueTimeShortcuts(['09:00', '', '18:00'])).toBe('["09:00","","18:00",""]');
    });
});

describe('due date shortcut setting', () => {
    test('parse, toggle and serialize', () => {
        expect(parseDueDateShortcuts('')).toHaveLength(14);
        expect(parseDueDateShortcuts('[]')).toEqual([]);
        expect(parseDueDateShortcuts('["tomorrow","today","x"]')).toEqual(['today', 'tomorrow']);
        expect(toggleDueDateShortcut(['tomorrow'], 'today', true)).toEqual(['today', 'tomorrow']);
        expect(toggleDueDateShortcut(['today', 'tomorrow'], 'today', false)).toEqual(['tomorrow']);
        expect(serializeDueDateShortcuts(['tomorrow', 'today'])).toBe('["today","tomorrow"]');
    });
});

describe('business calendar setting', () => {
    test('parseHolidayText reads dates, names and the CSV format', () => {
        const text = '2027-01-11 成人の日\n\n2027/1/1,元日\nbad line\n2027-02-30 x\n2027-01-01 dup\n2027-05-03';
        expect(parseHolidayText(text)).toEqual({
            holidays: [
                {date: '2027-01-01', name: '元日'},
                {date: '2027-01-11', name: '成人の日'},
                {date: '2027-05-03', name: ''},
            ],
            invalidLines: [4, 5],
        });
    });

    test('formatHolidayText', () => {
        expect(formatHolidayText([{date: '2027-01-01', name: '元日'}, {date: '2027-05-03', name: ''}])).toBe('2027-01-01 元日\n2027-05-03');
    });

    test('parse and serialize the setting', () => {
        expect(parseBusinessCalendar('')).toEqual({closedWeekdays: [0, 6], weekEnd: 'last_business_day', holidays: []});
        const value = '{"closed_weekdays":[6,0,9],"week_end":"sunday","holidays":[{"date":"2027-01-01","name":"元日"},{"date":"x"}]}';
        const calendar = parseBusinessCalendar(value);
        expect(calendar).toEqual({closedWeekdays: [0, 6], weekEnd: 'sunday', holidays: [{date: '2027-01-01', name: '元日'}]});
        expect(serializeBusinessCalendar(calendar)).toBe('{"closed_weekdays":[0,6],"week_end":"sunday","holidays":[{"date":"2027-01-01","name":"元日"}]}');
    });
});
