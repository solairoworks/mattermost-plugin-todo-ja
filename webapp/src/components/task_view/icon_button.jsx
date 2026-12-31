// Added in this fork: a square icon button that shows what it does when the mouse is over it.
// With showLabel, the meaning is always shown next to the icon instead.

import React from 'react';
import PropTypes from 'prop-types';

import LineIcon from '../icons/line_icon';

import './task_view.scss';

export default function IconButton({icon, label, onClick, variant, showLabel}) {
    const handleClick = (e) => {
        // The row toggles its details when clicked; a button must not.
        e.stopPropagation();
        onClick(e);
    };

    let className = 'todo-icon-button';
    if (variant) {
        className += ` todo-icon-button--${variant}`;
    }
    if (showLabel) {
        className += ' todo-icon-button--labeled';
    }

    return (
        <button
            type='button'
            className={className}
            aria-label={label}
            data-tip={showLabel ? null : label}
            onClick={handleClick}
        >
            <LineIcon
                name={icon}
                size={15}
            />
            {showLabel && <span>{label}</span>}
        </button>
    );
}

IconButton.propTypes = {
    icon: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    onClick: PropTypes.func.isRequired,
    variant: PropTypes.oneOf(['primary', 'danger']),
    showLabel: PropTypes.bool,
};
