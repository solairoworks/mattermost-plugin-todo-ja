// Added in this fork: the teams offered by the team selector of the assignee popup.

const compareTeams = (a, b) => (a.display_name || '').localeCompare(b.display_name || '');

export const sortTeams = (teams) => [...teams].sort(compareTeams);

// otherPublicTeams returns the teams the user has not joined and that anyone on the server can
// join. A system administrator also receives private teams from Mattermost, which are left out.
export const otherPublicTeams = (teams, joinedTeams) => {
    const joined = new Set(joinedTeams.map((team) => team.id));
    return sortTeams(teams.filter((team) => team.allow_open_invite && !team.delete_at && !joined.has(team.id)));
};
