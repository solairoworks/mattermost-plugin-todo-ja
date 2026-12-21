// Added in this fork: the bar above a task list with the sort order and the "expand all" button.
// The sort order menu looks like the menu that switches the list in the RHS header.

import React from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import CompassIcon from '../icons/compassIcons';
import LineIcon from '../icons/line_icon';
import Menu from '../../widget/menu';
import MenuItem from '../../widget/menuItem';
import MenuWrapper from '../../widget/menuWrapper';

import './task_view.scss';

export default function ListToolbar({sortValue, sortOptions, onSortChange, allExpanded, onToggleAll}) {
    const t = useTranslate();
    const current = sortOptions.find((option) => option.value === sortValue) || sortOptions[0];

    return (
        <div className='todo-toolbar'>
            <div className='todo-toolbar__sort'>
                <span>{t('todo.sort.label')}</span>
                <MenuWrapper>
                    <button
                        type='button'
                        className='todo-toolbar__dropdown'
                    >
                        {current ? current.label : ''}
                        <CompassIcon
                            icon='chevron-down'
                            className='todo-toolbar__chevron'
                        />
                    </button>
                    <Menu position='right'>
                        {sortOptions.map((option) => (
                            <MenuItem
                                key={option.value}
                                action={() => onSortChange(option.value)}
                                text={option.label}
                            />
                        ))}
                    </Menu>
                </MenuWrapper>
            </div>
            <button
                type='button'
                className='todo-toolbar__expand'
                onClick={onToggleAll}
            >
                <LineIcon
                    name={allExpanded ? 'fold' : 'unfold'}
                    size={12}
                />
                {t(allExpanded ? 'todo.rhs.collapse_all' : 'todo.rhs.expand_all')}
            </button>
        </div>
    );
}

ListToolbar.propTypes = {
    sortValue: PropTypes.string.isRequired,
    sortOptions: PropTypes.arrayOf(PropTypes.shape({
        value: PropTypes.string.isRequired,
        label: PropTypes.string.isRequired,
    })).isRequired,
    onSortChange: PropTypes.func.isRequired,
    allExpanded: PropTypes.bool.isRequired,
    onToggleAll: PropTypes.func.isRequired,
};
