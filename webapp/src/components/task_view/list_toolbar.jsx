// Added in this fork: the bar above a task list with the sort order and the "expand all" button.

import React from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import LineIcon from '../icons/line_icon';

import './task_view.scss';

export default function ListToolbar({sortValue, sortOptions, onSortChange, allExpanded, onToggleAll}) {
    const t = useTranslate();

    return (
        <div className='todo-toolbar'>
            <label className='todo-toolbar__sort'>
                <span>{t('todo.sort.label')}</span>
                <select
                    className='todo-toolbar__select'
                    value={sortValue}
                    onChange={(e) => onSortChange(e.target.value)}
                >
                    {sortOptions.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>
            </label>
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
