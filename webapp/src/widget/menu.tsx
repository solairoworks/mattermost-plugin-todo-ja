import React from 'react';

import './menu.scss';

type Props = {
    children: React.ReactNode;
    position?: 'bottom' | 'top' | 'left' | 'right';
    onClick?: (e: React.MouseEvent) => void;
};

export default class Menu extends React.PureComponent<Props> {
    static defaultProps = {
        position: 'bottom' as const,
    };

    render() {
        const {children, position, onClick} = this.props;

        return (
            <div
                className={`Menu Menu--${position}`}
                onClick={onClick}
            >
                <ul onClick={onClick}>
                    {children}
                </ul>
            </div>
        );
    }
}
