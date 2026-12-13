import React from 'react';
import PropTypes from 'prop-types';

import Button from '../../widget/buttons/button';
import CompassIcon from '../icons/compassIcons';
import {useTranslate} from '../../i18n';

function RemoveButton(props) {
    const t = useTranslate();

    return (
        <Button
            emphasis='tertiary'
            size='xsmall'
            icon={<CompassIcon icon='close'/>}
            onClick={() => props.remove(props.issueId)}
        >
            {t('todo.button.wont_do')}
        </Button>
    );
}

RemoveButton.propTypes = {
    issueId: PropTypes.string.isRequired,
    remove: PropTypes.func.isRequired,
};

export default RemoveButton;