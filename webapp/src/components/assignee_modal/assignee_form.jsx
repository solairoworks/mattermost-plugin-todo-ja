import React, {useState, useCallback} from 'react';
import PropTypes from 'prop-types';

import AutocompleteSelector from '../user_selector/autocomplete_selector';
import Button from '../../widget/buttons/button';
import IconButton from '../../widget/iconButton/iconButton';

import CompassIcon from '../icons/compassIcons';

import {useEscapeKey} from '../../hooks/useEscapeKey';
import {useTranslate} from '../../i18n';

const AssigneeForm = (
    {
        close,
        autocompleteUsers,
        theme,
        getAssignee,
        removeAssignee,
        removeEditingTodo,
        changeAssignee,
        editingTodo,
        currentAssignee,
    },
) => {
    const t = useTranslate();

    // When opened from the add card, start from the user already chosen there.
    // When changing the assignee of an existing todo, always start empty.
    const [assignee, setAssignee] = useState(editingTodo ? null : (currentAssignee || null));

    const submit = useCallback(() => {
        if (editingTodo && assignee) {
            changeAssignee(editingTodo, assignee.username);
            removeEditingTodo();
        } else if (assignee) {
            getAssignee(assignee);
        } else {
            removeAssignee();
        }
        close();
    }, [close, changeAssignee, removeAssignee, getAssignee, assignee, removeEditingTodo, editingTodo]);

    const closeModal = useCallback(() => {
        removeEditingTodo();
        close();
    }, [close, removeEditingTodo]);

    // Clear editingTodo on Escape too, so a later open from the add card
    // is not treated as a change of assignee for a previous todo.
    useEscapeKey(closeModal);

    const changeAssigneeDropdown = (selected) => {
        setAssignee(selected || null);
    };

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
                <AutocompleteSelector
                    autoFocus={true}
                    id='send_to_user'
                    value={assignee}
                    loadOptions={autocompleteUsers}
                    onChange={changeAssigneeDropdown}
                    placeholder={''}
                    theme={theme}
                />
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
                        disabled={!assignee && (Boolean(editingTodo) || !currentAssignee)}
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
    autocompleteUsers: PropTypes.func.isRequired,
    getAssignee: PropTypes.func.isRequired,
    editingTodo: PropTypes.string,
    currentAssignee: PropTypes.object,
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
