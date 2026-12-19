import {
    formatUserDisplayName,
    splitMentions,
    NAME_DISPLAY_USERNAME,
    NAME_DISPLAY_NICKNAME_FULLNAME,
    NAME_DISPLAY_FULLNAME,
} from './user_display';

describe('formatUserDisplayName', () => {
    const user = {username: 'taro', first_name: 'Taro', last_name: 'Yamada', nickname: 'Tarochan'};

    it('returns the username when the setting is username', () => {
        expect(formatUserDisplayName(user, NAME_DISPLAY_USERNAME)).toBe('taro');
    });

    it('returns the full name when the setting is full_name', () => {
        expect(formatUserDisplayName(user, NAME_DISPLAY_FULLNAME)).toBe('Taro Yamada');
    });

    it('prefers the nickname when the setting is nickname_full_name', () => {
        expect(formatUserDisplayName(user, NAME_DISPLAY_NICKNAME_FULLNAME)).toBe('Tarochan');
        expect(formatUserDisplayName({...user, nickname: ''}, NAME_DISPLAY_NICKNAME_FULLNAME)).toBe('Taro Yamada');
    });

    it('falls back to the username when the name is empty', () => {
        expect(formatUserDisplayName({username: 'hanako'}, NAME_DISPLAY_FULLNAME)).toBe('hanako');
        expect(formatUserDisplayName({username: 'hanako'}, NAME_DISPLAY_NICKNAME_FULLNAME)).toBe('hanako');
    });

    it('returns the fallback for an unknown user', () => {
        expect(formatUserDisplayName(null, NAME_DISPLAY_FULLNAME, 'ghost')).toBe('ghost');
        expect(formatUserDisplayName(undefined, NAME_DISPLAY_FULLNAME)).toBe('');
    });
});

describe('splitMentions', () => {
    it('splits mentions from plain text', () => {
        expect(splitMentions('@taro さん から新しいタスクが届きました')).toEqual([
            {username: 'taro'},
            ' さん から新しいタスクが届きました',
        ]);
    });

    it('handles several mentions and usernames with symbols', () => {
        expect(splitMentions('@a.b-c_d sent a Todo to @e.')).toEqual([
            {username: 'a.b-c_d'},
            ' sent a Todo to ',
            {username: 'e'},
            '.',
        ]);
    });

    it('returns the text as is when there is no mention', () => {
        expect(splitMentions('no mention')).toEqual(['no mention']);
        expect(splitMentions('')).toEqual([]);
    });
});
