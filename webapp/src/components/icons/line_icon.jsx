// Added in this fork: the line icons of the task lists (who asked whom, dates, actions). They
// share the look of the icons of the notification cards. Feather icons (MIT License), inline SVG.

import React from 'react';
import PropTypes from 'prop-types';

const ICON_PATHS = {
    inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],
    send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
    user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z'],
    clock: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', 'M12 6v6l4 2'],
    approved: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'M22 4L12 14.01l-3-3'],
    declined: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', 'M15 9l-6 6', 'M9 9l6 6'],
    calendar: ['M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'M16 2v4', 'M8 2v4', 'M3 10h18'],
    edit: ['M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z'],
    link: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
    description: ['M21 6H3', 'M15 10H3', 'M21 14H3', 'M15 18H3'],
    comment: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    bell: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
    assign: ['M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M8.5 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M20 8v6', 'M23 11h-6'],
    trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
    help: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01'],
    tasks: ['M9 11l3 3L22 4', 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'],
    flag: ['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', 'M4 22v-7'],
    check: ['M20 6L9 17l-5-5'],
    undo: ['M1 4v6h6', 'M3.51 15a9 9 0 1 0 2.13-9.36L1 10'],
    unfold: ['M7 15l5 5 5-5', 'M7 9l5-5 5 5'],
    fold: ['M7 20l5-5 5 5', 'M7 4l5 5 5-5'],
};

export const LINE_ICON_NAMES = Object.keys(ICON_PATHS);

export default function LineIcon({name, size}) {
    return (
        <svg
            className='todo-line-icon'
            width={size}
            height={size}
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden='true'
        >
            {(ICON_PATHS[name] || []).map((path) => (
                <path
                    key={path}
                    d={path}
                />
            ))}
        </svg>
    );
}

LineIcon.propTypes = {
    name: PropTypes.oneOf(LINE_ICON_NAMES).isRequired,
    size: PropTypes.number,
};

LineIcon.defaultProps = {
    size: 14,
};
