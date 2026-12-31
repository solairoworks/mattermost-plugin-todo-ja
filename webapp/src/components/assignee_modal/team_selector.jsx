// Added in this fork: chooses the team whose members are offered as assignees. Teams the user has
// not joined are loaded only when the last item of the list is chosen.

import React, {useEffect, useMemo, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import {useDispatch, useSelector} from 'react-redux';
import Select from 'react-select';

import {getMyTeams} from 'mattermost-redux/selectors/entities/teams';

import {fetchOtherPublicTeams} from '../../actions';
import {useTranslate} from '../../i18n';
import {sortTeams} from '../../teams';
import {getSelectStyles} from '../user_selector/select_styles';

import './team_selector.scss';

// The last item of the list, by the state of loading the teams the user has not joined.
const LAST_ITEMS = {
    initial: {label: 'todo.assignee_modal.teams_show'},
    loading: {label: 'todo.assignee_modal.teams_loading', isDisabled: true},
    error: {label: 'todo.assignee_modal.teams_error'},
    loaded: {label: 'todo.assignee_modal.teams_none', isDisabled: true},
};

const toOption = (team) => ({value: team.id, label: team.display_name});

// The last item stays in the list while searching.
const filterOption = ({data}, input) => data.isLast || data.label.toLowerCase().includes(input.trim().toLowerCase());

const getStyles = (theme) => {
    const styles = getSelectStyles(theme);
    return {
        ...styles,
        option: (base, state) => ({
            ...styles.option(base, state),
            ...(state.data.isLast && {
                color: state.isDisabled ? theme.centerChannelColor : theme.linkColor || theme.buttonBg,
                borderTop: '1px solid rgba(var(--center-channel-color-rgb), 0.16)',
            }),
        }),
    };
};

export default function TeamSelector({teamId, onChange, theme}) {
    const t = useTranslate();
    const dispatch = useDispatch();
    const myTeams = useSelector(getMyTeams);
    const joined = useMemo(() => sortTeams(myTeams).map(toOption), [myTeams]);

    const [status, setStatus] = useState('initial');
    const [others, setOthers] = useState([]);
    const [isOpen, setIsOpen] = useState(false);

    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const loadOthers = async () => {
        setStatus('loading');
        let teams = [];
        let result = 'loaded';
        try {
            teams = await dispatch(fetchOtherPublicTeams());
        } catch (error) {
            result = 'error';
        }
        if (mounted.current) {
            setOthers(teams.map(toOption));
            setStatus(result);
        }
    };

    // The list stays open while the other teams are added to it.
    const choose = (option) => {
        if (option.isLast) {
            loadOthers();
            return;
        }
        setIsOpen(false);
        onChange(option.value);
    };

    const lastItem = LAST_ITEMS[status];
    const options = others.length > 0 ? [
        {label: t('todo.assignee_modal.teams_joined'), options: joined},
        {label: t('todo.assignee_modal.teams_public'), options: others},
    ] : [...joined, {...lastItem, value: '', label: t(lastItem.label), isLast: true}];

    return (
        <div className='todo-team-selector'>
            <label
                className='todo-team-selector__label'
                htmlFor='todo-assignee-team'
            >
                {t('todo.assignee_modal.team')}
            </label>
            <Select
                inputId='todo-assignee-team'
                value={[...joined, ...others].find((option) => option.value === teamId) || null}
                options={options}
                onChange={choose}
                filterOption={filterOption}
                menuIsOpen={isOpen}
                onMenuOpen={() => setIsOpen(true)}
                onMenuClose={() => setIsOpen(false)}
                closeMenuOnSelect={false}
                blurInputOnSelect={false} // Otherwise the list closes on touch screens.
                noOptionsMessage={() => t('todo.assignee_modal.teams_no_match')}
                placeholder={''}
                styles={getStyles(theme)}
            />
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
    theme: PropTypes.object.isRequired,
};
