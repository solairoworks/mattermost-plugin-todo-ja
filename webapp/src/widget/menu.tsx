import React from 'react';

import {InjectedI18nProps, withI18n} from '../i18n';

import './menu.scss';

type Props = InjectedI18nProps & {
    children: React.ReactNode;
    position?: 'bottom' | 'top' | 'left' | 'right';
    onClick?: (e: React.MouseEvent) => void;
};

class Menu extends React.PureComponent<Props> {
    static defaultProps = {
        position: 'bottom' as const,
    };

    render() {
        const {children, position, onClick, t} = this.props;

        return (
            <div
                className={`Menu Menu--${position}`}
                onClick={onClick}
            >
                <ul className='Menu__content dropdown-menu'>
                    {children}
                    <li className='Menu__cancel'>
                        <button
                            type='button'
                            className='style--none'
                        >
                            {t('todo.common.cancel')}
                        </button>
                    </li>
                </ul>
            </div>
        );
    }
}

export default withI18n(Menu);