import React from 'react';
import PropTypes from 'prop-types';

import Button from '../../widget/buttons/button';
import CompassIcon from '../icons/compassIcons';
import {useTranslate} from '../../i18n';

function BumpButton(props) {
    const t = useTranslate();

    return (
        <Button
            emphasis='tertiary'
            size='xsmall'
            icon={<CompassIcon icon='bell-outline'/>}
            onClick={() => props.bump(props.issueId)}
        >
            {t('todo.button.bump')}
        </Button>
    );
}

BumpButton.propTypes = {
    issueId: PropTypes.string.isRequired,
    bump: PropTypes.func.isRequired,
};

export default BumpButton;