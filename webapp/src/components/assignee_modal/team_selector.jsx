// Added in this fork: chooses the team whose members are offered as assignees. Teams the user has
// not joined are loaded only when asked for.

import React, {useEffect, useMemo, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import {useDispatch, useSelector} from 'react-redux';

import {getMyTeams} from 'mattermost-redux/selectors/entities/teams';

import {fetchOtherPublicTeams} from '../../actions';
import {useTranslate} from '../../i18n';
import {sortTeams} from '../../teams';

import './team_selector.scss';

const renderTeam = (team) => (
    <option
        key={team.id}
        value={team.id}
    >
        {team.display_name}
    </option>
);

export default function TeamSelector({teamId, onChange}) {
    const t = useTranslate();
    const dispatch = useDispatch();
    const myTeams = useSelector(getMyTeams);
    const joinedTeams = useMemo(() => sortTeams(myTeams), [myTeams]);

    // status: '' (not asked for), 'loading', 'loaded' or 'error'.
    const [status, setStatus] = useState('');
    const [otherTeams, setOtherTeams] = useState([]);

    const select = useRef(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const showOtherTeams = async () => {
        // The button goes away, so the focus moves to the selector it adds teams to.
        select.current.focus();
        setStatus('loading');
        let teams = [];
        let result = 'loaded';
        try {
            teams = await dispatch(fetchOtherPublicTeams());
        } catch (error) {
            result = 'error';
        }
        if (mounted.current) {
            setOtherTeams(teams);
            setStatus(result);
        }
    };

    let note = '';
    if (status === 'loading') {
        note = t('todo.assignee_modal.teams_loading');
    } else if (status === 'error') {
        note = t('todo.assignee_modal.teams_error');
    } else if (status === 'loaded') {
        note = t(otherTeams.length > 0 ? 'todo.assignee_modal.teams_shown' : 'todo.assignee_modal.teams_none');
    }

    return (
        <div className='todo-team-selector'>
            <label
                className='todo-team-selector__label'
                htmlFor='todo-assignee-team'
            >
                {t('todo.assignee_modal.team')}
            </label>
            <select
                ref={select}
                id='todo-assignee-team'
                className='todo-team-selector__select'
                value={teamId}
                onChange={(e) => onChange(e.target.value)}
            >
                {otherTeams.length > 0 ? (
                    <>
                        <optgroup label={t('todo.assignee_modal.teams_joined')}>
                            {joinedTeams.map(renderTeam)}
                        </optgroup>
                        <optgroup label={t('todo.assignee_modal.teams_public')}>
                            {otherTeams.map(renderTeam)}
                        </optgroup>
                    </>
                ) : joinedTeams.map(renderTeam)}
            </select>
            <div className='todo-team-selector__footer'>
                {(status === '' || status === 'error') && (
                    <button
                        type='button'
                        className='todo-team-selector__show'
                        onClick={showOtherTeams}
                    >
                        {t('todo.assignee_modal.teams_show')}
                    </button>
                )}
                <span role='status'>{note}</span>
            </div>
            <label
                className='todo-team-selector__label'
                htmlFor='todo-assignee-input'
            >
                {t('todo.assignee_modal.people')}
            </label>
        </div>
    );
}

TeamSelector.propTypes = {
    teamId: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
};
