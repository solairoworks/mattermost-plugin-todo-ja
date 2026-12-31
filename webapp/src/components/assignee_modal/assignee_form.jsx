import React, {useState, useCallback} from 'react';
import PropTypes from 'prop-types';

import AutocompleteSelector from '../user_selector/autocomplete_selector';
import Button from '../../widget/buttons/button';
import IconButton from '../../widget/iconButton/iconButton';

import CompassIcon from '../icons/compassIcons';

import {MAX_BULK_ASSIGNEES} from '../../bulk_assign';
import {useEscapeKey} from '../../hooks/useEscapeKey';
import {useTranslate} from '../../i18n';
import {TaskCountsContext, TaskCountPanel} from '../user_selector/task_count';

import TeamSelector from './team_selector';
import {useTaskCounts} from './use_task_counts';

const AssigneeForm = (
    {
        close,
        autocompleteTeamUsers,
        fetchTaskCounts,
        theme,
        setAssignees,
        removeAssignee,
        removeEditingTodo,
        changeAssignee,
        editingTodo,
        currentAssignees,
        currentTeamId,
    },
) => {
    const t = useTranslate();

    // Changing the assignee of an existing todo takes one person and always starts empty. A new todo
    // can be given to several people, and starts from those already chosen on the add card.
    const isChange = Boolean(editingTodo);
    const [assignee, setAssignee] = useState(null);
    const [selected, setSelected] = useState(currentAssignees);

    // The team whose members are searched. Changing it keeps the people already chosen.
    const [teamId, setTeamId] = useState(currentTeamId);
    const [teamChanged, setTeamChanged] = useState(false);
    const changeTeam = useCallback((id) => {
        setTeamId(id);
        setTeamChanged(true);
    }, []);
    const loadUsers = useCallback((input) => autocompleteTeamUsers(input, teamId), [autocompleteTeamUsers, teamId]);
    const {counts, loadOptions} = useTaskCounts(loadUsers, fetchTaskCounts, currentAssignees);

    const submit = useCallback(() => {
        if (editingTodo && assignee) {
            changeAssignee(editingTodo, assignee.username);
            removeEditingTodo();
        } else if (!editingTodo && selected.length > 0) {
            setAssignees(selected);
        } else {
            removeAssignee();
        }
        close();
    }, [close, changeAssignee, removeAssignee, setAssignees, assignee, selected, removeEditingTodo, editingTodo]);

    const closeModal = useCallback(() => {
        removeEditingTodo();
        close();
    }, [close, removeEditingTodo]);

    // Clear editingTodo on Escape too, so a later open from the add card
    // is not treated as a change of assignee for a previous todo.
    useEscapeKey(closeModal);

    let note = '';
    if (!isChange && selected.length >= MAX_BULK_ASSIGNEES) {
        note = t('todo.assignee_modal.limit', {max: MAX_BULK_ASSIGNEES});
    } else if (!isChange && selected.length > 1) {
        note = t('todo.assignee_modal.selected', {count: selected.length});
    }

    const style = getStyle(theme);

    return (
        <div
            style={style.backdrop}
        >
            <div style={style.modal}>
                <h1 style={style.heading}>{t('todo.assignee_modal.heading')}</h1>
                <IconButton
                    size='medium'
                    style={style.closeIcon}
                    onClick={closeModal}
                    icon={<CompassIcon icon='close'/>}
                />
                <TeamSelector
                    teamId={teamId}
                    onChange={changeTeam}
                />
                <TaskCountsContext.Provider value={counts}>
                    {/* The key drops the candidates of the previous team. Only the first one takes the
                        focus, so that the team can be changed with the arrow keys. */}
                    <AutocompleteSelector
                        key={teamId}
                        autoFocus={!teamChanged}
                        inputId='todo-assignee-input'
                        value={isChange ? assignee : selected}
                        isMulti={!isChange}
                        maxSelected={MAX_BULK_ASSIGNEES}
                        loadOptions={loadOptions}
                        onChange={isChange ? setAssignee : setSelected}
                        placeholder={''}
                        theme={theme}
                    />
                    <TaskCountPanel users={isChange ? [assignee].filter(Boolean) : selected}/>
                </TaskCountsContext.Provider>
                {note && <div style={style.note}>{note}</div>}
                <div
                    className='todoplugin-button-container'
                    style={style.buttons}
                >
                    <Button
                        emphasis='tertiary'
                        size='medium'
                        onClick={closeModal}
                    >
                        {t('todo.common.cancel')}
                    </Button>
                    <Button
                        emphasis='primary'
                        size='medium'
                        onClick={submit}
                        disabled={isChange ? !assignee : selected.length === 0 && currentAssignees.length === 0}
                    >
                        {t('todo.assignee_modal.assign')}
                    </Button>
                </div>
            </div>
        </div>
    );
};

AssigneeForm.propTypes = {
    close: PropTypes.func.isRequired,
    theme: PropTypes.object.isRequired,
    autocompleteTeamUsers: PropTypes.func.isRequired,
    fetchTaskCounts: PropTypes.func.isRequired,
    setAssignees: PropTypes.func.isRequired,
    editingTodo: PropTypes.string,
    currentAssignees: PropTypes.array.isRequired,
    currentTeamId: PropTypes.string.isRequired,
    removeAssignee: PropTypes.func.isRequired,
    removeEditingTodo: PropTypes.func.isRequired,
    changeAssignee: PropTypes.func.isRequired,
};

const getStyle = (theme) => ({
    backdrop: {
        position: 'fixed',
        display: 'flex',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.50)',
        zIndex: 2000,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modal: {
        position: 'relative',
        width: 600,
        padding: 24,
        borderRadius: 8,
        maxWidth: '100%',
        color: theme.centerChannelColor,
        backgroundColor: theme.centerChannelBg,
    },
    buttons: {
        marginTop: 24,
    },
    note: {
        marginTop: 8,
        fontSize: 12,
        opacity: 0.72,
    },
    heading: {
        fontSize: 20,
        fontWeight: 600,
        margin: '0 0 24px 0',
    },
    closeIcon: {
        position: 'absolute',
        top: 8,
        right: 8,
    },
});

export default AssigneeForm;
