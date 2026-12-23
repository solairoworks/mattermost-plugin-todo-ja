import React from 'react';
import PropTypes from 'prop-types';

import CompassIcon from '../icons/compassIcons';

const CompleteButton = (props) => {
    const {active, onComplete} = props;

    return (
        <button
            className={`todo-item__checkbox ${active ? 'todo-item__checkbox--active' : ''}`}
            onClick={active ? null : onComplete}
        >
            <CompassIcon
                icon='check'
                className='CheckIcon'
            />
        </button>
    );
};

CompleteButton.propTypes = {
    active: PropTypes.bool,
    onComplete: PropTypes.func.isRequired,
};

export default CompleteButton;
