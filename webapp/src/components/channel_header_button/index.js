// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {connect} from 'react-redux';

import {isRhsVisible} from 'selectors';

import ChannelHeaderButton from './channel_header_button';

function mapStateToProps(state) {
    return {
        shouldHighlight: isRhsVisible(state),
    };
}

export default connect(mapStateToProps)(ChannelHeaderButton);
