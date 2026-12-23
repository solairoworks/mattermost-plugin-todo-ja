// Added in this fork: the icon at the head of a notification card. Moved out of post_type_todo.jsx.

import React from 'react';
import PropTypes from 'prop-types';

export default function CardIcon({type, color}) {
    const commonProps = {
        width: '16',
        height: '16',
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: color,
        strokeWidth: '2',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        style: {flexShrink: 0},
    };

    switch (type) {
    case 'accepted':
    case 'completed':
        return (
            <svg {...commonProps}>
                <path d='M22 11.08V12a10 10 0 1 1-5.93-9.14'/>
                <polyline points='22 4 12 14.01 9 11.01'/>
            </svg>
        );
    case 'declined':
    case 'blocked':
        return (
            <svg {...commonProps}>
                <circle
                    cx='12'
                    cy='12'
                    r='10'
                />
                <line
                    x1='4.93'
                    y1='4.93'
                    x2='19.07'
                    y2='19.07'
                />
            </svg>
        );
    case 'deleted':
        return (
            <svg {...commonProps}>
                <polyline points='3 6 5 6 21 6'/>
                <path d='M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'/>
                <path d='M10 11v6'/>
                <path d='M14 11v6'/>
            </svg>
        );
    case 'edited':
        return (
            <svg {...commonProps}>
                <path d='M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/>
                <path d='M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z'/>
            </svg>
        );
    case 'reopened':
        return (
            <svg {...commonProps}>
                <polyline points='1 4 1 10 7 10'/>
                <path d='M3.51 15a9 9 0 1 0 2.13-9.36L1 10'/>
            </svg>
        );
    case 'help':
        return (
            <svg {...commonProps}>
                <circle
                    cx='12'
                    cy='12'
                    r='10'
                />
                <path d='M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'/>
                <line
                    x1='12'
                    y1='17'
                    x2='12.01'
                    y2='17'
                />
            </svg>
        );
    case 'bumped':
        return (
            <svg {...commonProps}>
                <path d='M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9'/>
                <path d='M13.73 21a2 2 0 0 1-3.46 0'/>
            </svg>
        );
    case 'reminder':
        return (
            <svg {...commonProps}>
                <rect
                    x='3'
                    y='4'
                    width='18'
                    height='18'
                    rx='2'
                />
                <line
                    x1='16'
                    y1='2'
                    x2='16'
                    y2='6'
                />
                <line
                    x1='8'
                    y1='2'
                    x2='8'
                    y2='6'
                />
                <line
                    x1='3'
                    y1='10'
                    x2='21'
                    y2='10'
                />
            </svg>
        );
    default:
        return (
            <svg {...commonProps}>
                <polyline points='9 11 12 14 22 4'/>
                <path d='M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'/>
            </svg>
        );
    }
}

CardIcon.propTypes = {
    type: PropTypes.string,
    color: PropTypes.string.isRequired,
};
