import {otherPublicTeams, sortTeams} from './teams';

const ids = (teams) => teams.map((team) => team.id);

test('sortTeams sorts by display name without changing the given list', () => {
    const teams = [{id: '1', display_name: 'B'}, {id: '2', display_name: 'A'}];
    expect(ids(sortTeams(teams))).toEqual(['2', '1']);
    expect(ids(teams)).toEqual(['1', '2']);
});

test('otherPublicTeams keeps only public, active teams that the user has not joined', () => {
    const teams = [
        {id: 'other', display_name: 'Z', allow_open_invite: true, delete_at: 0},
        {id: 'first', display_name: 'A', allow_open_invite: true, delete_at: 0},
        {id: 'joined', display_name: 'B', allow_open_invite: true, delete_at: 0},
        {id: 'private', display_name: 'C', allow_open_invite: false, delete_at: 0},
        {id: 'archived', display_name: 'D', allow_open_invite: true, delete_at: 1},
    ];
    expect(ids(otherPublicTeams(teams, [{id: 'joined'}]))).toEqual(['first', 'other']);
});
