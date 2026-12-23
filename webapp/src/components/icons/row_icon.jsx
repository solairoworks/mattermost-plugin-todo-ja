// Added in this fork: the line icons of the notification cards (title, description, who asked
// whom, due date). Feather icons (MIT License), inline SVG. The task lists use line_icon.jsx.

import React from 'react';
import PropTypes from 'prop-types';

const ICON_PATHS = {
    title: (
        <React.Fragment>
            <polyline points='9 11 12 14 22 4'/>
            <path d='M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'/>
        </React.Fragment>
    ),
    description: (
        <React.Fragment>
            <line
                x1='17'
                y1='10'
                x2='3'
                y2='10'
            />
            <line
                x1='21'
                y1='6'
                x2='3'
                y2='6'
            />
            <line
                x1='21'
                y1='14'
                x2='3'
                y2='14'
            />
            <line
                x1='17'
                y1='18'
                x2='3'
                y2='18'
            />
        </React.Fragment>
    ),
    comment: <path d='M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'/>,
    due: (
        <React.Fragment>
            <circle
                cx='12'
                cy='12'
                r='10'
            />
            <polyline points='12 6 12 12 16 14'/>
        </React.Fragment>
    ),
    people: (
        <React.Fragment>
            <path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'/>
            <circle
                cx='9'
                cy='7'
                r='4'
            />
            <path d='M23 21v-2a4 4 0 0 0-3-3.87'/>
            <path d='M16 3.13a4 4 0 0 1 0 7.75'/>
        </React.Fragment>
    ),
};

export default function RowIcon({name, color}) {
    return (
        <svg
            width='16'
            height='16'
            viewBox='0 0 24 24'
            fill='none'
            stroke={color}
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            style={{flexShrink: 0, marginTop: '2px'}}
            aria-hidden='true'
        >
            {ICON_PATHS[name]}
        </svg>
    );
}

RowIcon.propTypes = {
    name: PropTypes.oneOf(['title', 'description', 'people', 'due', 'comment']).isRequired,
    color: PropTypes.string.isRequired,
};
