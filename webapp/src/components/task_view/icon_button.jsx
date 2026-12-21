// Added in this fork: a square icon button that shows what it does when the mouse is over it.

import React from 'react';
import PropTypes from 'prop-types';

import LineIcon from '../icons/line_icon';

import './task_view.scss';

export default function IconButton({icon, label, onClick, variant}) {
    const handleClick = (e) => {
        // The row toggles its details when clicked; a button must not.
        e.stopPropagation();
        onClick(e);
    };

    return (
        <button
            type='button'
            className={'todo-icon-button' + (variant ? ` todo-icon-button--${variant}` : '')}
            aria-label={label}
            data-tip={label}
            onClick={handleClick}
        >
            <LineIcon
                name={icon}
                size={15}
            />
        </button>
    );
}

IconButton.propTypes = {
    icon: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    onClick: PropTypes.func.isRequired,
    variant: PropTypes.oneOf(['primary', 'danger']),
};
