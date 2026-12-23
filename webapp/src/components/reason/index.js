// Added in this fork.

import {connect} from 'react-redux';
import {bindActionCreators} from 'redux';

import {closeReasonModal, decline, openTodoToast, requestHelp} from '../../actions';
import {getReasonModal, isDeclineReasonRequired, isHelpCommentRequired, isHistoryEnabled} from '../../selectors';

import ReasonModal from './reason_modal';

const mapStateToProps = (state) => ({
    request: getReasonModal(state),
    helpRequired: isHelpCommentRequired(state),
    declineRequired: isDeclineReasonRequired(state),
    historyEnabled: isHistoryEnabled(state),
});

const mapDispatchToProps = (dispatch) => ({
    actions: bindActionCreators({
        close: closeReasonModal,
        decline,
        requestHelp,
        openTodoToast,
    }, dispatch),
});

export default connect(mapStateToProps, mapDispatchToProps)(ReasonModal);
