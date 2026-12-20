// Added in this fork: shows the rank of a task in the text color set in the System Console.

import React from 'react';
import PropTypes from 'prop-types';
import {useSelector} from 'react-redux';

import {getRankColors} from '../../selectors';
import {getRankColor} from '../../task_meta';

import './task_meta.scss';

export default function RankBadge({rank}) {
    const rankColors = useSelector(getRankColors);
    if (!rank) {
        return null;
    }

    const color = getRankColor(rankColors, rank);
    return (
        <span
            className='todo-rank'
            style={color ? {color} : null}
        >
            {rank}
        </span>
    );
}

RankBadge.propTypes = {
    rank: PropTypes.string,
};
