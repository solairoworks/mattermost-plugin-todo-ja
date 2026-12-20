import {
    formatUserDisplayName,
    splitMentions,
    isSelfQuery,
    pinUserFirst,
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
        expect(formatUserDisplayName(null, NAME_DISPLAY_FULLNAME)).toBe('');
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

describe('isSelfQuery', () => {
    it('matches @me regardless of case and spaces', () => {
        expect(isSelfQuery('@me')).toBe(true);
        expect(isSelfQuery(' @ME ')).toBe(true);
    });

    it('does not match other input', () => {
        expect(isSelfQuery('me')).toBe(false);
        expect(isSelfQuery('@mei')).toBe(false);
        expect(isSelfQuery('')).toBe(false);
        expect(isSelfQuery(null)).toBe(false);
    });
});

describe('pinUserFirst', () => {
    const me = {id: 'me', username: 'shun'};
    const a = {id: 'a', username: 'alice'};
    const b = {id: 'b', username: 'bob'};

    it('moves the current user to the top', () => {
        expect(pinUserFirst([a, me, b], me)).toEqual([me, a, b]);
    });

    it('does not add the current user when missing by default', () => {
        expect(pinUserFirst([a, b], me)).toEqual([a, b]);
    });

    it('adds the current user when missing and includeIfMissing is set', () => {
        expect(pinUserFirst([a, b], me, true)).toEqual([me, a, b]);
        expect(pinUserFirst([], me, true)).toEqual([me]);
    });

    it('returns the list as is without a current user', () => {
        expect(pinUserFirst([a, b], null, true)).toEqual([a, b]);
    });
});
