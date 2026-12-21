// Added in this fork: one line of the details of a task: an icon, the name of the item and its value.

import React from 'react';
import PropTypes from 'prop-types';

import LineIcon from '../icons/line_icon';

import './task_view.scss';

export default function DetailRow({icon, label, children}) {
    return (
        <div className='todo-detail__row'>
            <span className='todo-detail__label'>
                <LineIcon name={icon}/>
                {label}
            </span>
            <span className='todo-detail__value'>{children}</span>
        </div>
    );
}

DetailRow.propTypes = {
    icon: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    children: PropTypes.node,
};
