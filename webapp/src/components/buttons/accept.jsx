import React from 'react';
import PropTypes from 'prop-types';

import Button from '../../widget/buttons/button';
import CompassIcon from '../icons/compassIcons';
import {useTranslate} from '../../i18n';

function AcceptButton(props) {
    const t = useTranslate();

    return (
        <Button
            emphasis='primary'
            size='xsmall'
            icon={<CompassIcon icon='check'/>}
            onClick={() => props.accept(props.issueId)}
        >
            {t('todo.button.accept')}
        </Button>
    );
}

AcceptButton.propTypes = {
    issueId: PropTypes.string.isRequired,
    accept: PropTypes.func.isRequired,
};

export default AcceptButton;