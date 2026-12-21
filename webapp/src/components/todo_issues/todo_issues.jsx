// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import PropTypes from 'prop-types';

import {
    makeStyleFromTheme,
    changeOpacity,
} from 'mattermost-redux/utils/theme_utils';

import TodoItem from '../todo_item';
import Tada from '../../illustrations/tada';
import {useTranslate} from '../../i18n';

function ToDoIssues(props) {
    const t = useTranslate();
    const style = getStyle(props.theme);
    const {theme, siteURL, accept, decline, complete, list, remove, bump, requestHelp, addVisible, issues, isExpanded, onToggleExpand} = props;

    let emptyState = (
        <div style={style.completed.container}>
            <Tada/>
            <h3 style={style.completed.title}>{t('todo.empty.title')}</h3>
            <p style={style.completed.subtitle}>
                {t('todo.empty.subtitle')}
            </p>
        </div>
    );

    if (addVisible) {
        emptyState = null;
    }

    if (!issues.length) {
        return emptyState;
    }

    return issues.map((issue) => (
        <TodoItem
            issue={issue}
            theme={theme}
            siteURL={siteURL}
            accept={accept}
            decline={decline}
            complete={complete}
            list={list}
            remove={remove}
            bump={bump}
            requestHelp={requestHelp}
            expanded={isExpanded(issue.id)}
            onToggleExpand={onToggleExpand}
            key={issue.id}
        />
    ));
}

ToDoIssues.propTypes = {
    addVisible: PropTypes.bool.isRequired,
    remove: PropTypes.func.isRequired,
    issues: PropTypes.arrayOf(PropTypes.object),
    theme: PropTypes.object.isRequired,
    siteURL: PropTypes.string.isRequired,
    complete: PropTypes.func.isRequired,
    accept: PropTypes.func.isRequired,
    decline: PropTypes.func,
    bump: PropTypes.func.isRequired,
    requestHelp: PropTypes.func,
    list: PropTypes.string.isRequired,
    isExpanded: PropTypes.func.isRequired,
    onToggleExpand: PropTypes.func.isRequired,
};

const getStyle = makeStyleFromTheme((theme) => {
    return {
        container: {
            padding: '8px 20px',
            display: 'flex',
            alignItems: 'flex-start',
        },
        completed: {
            container: {
                textAlign: 'center',
                padding: '116px 40px',
            },
            title: {
                fontSize: 20,
                fontWeight: 600,
            },
            subtitle: {
                fontSize: 14,
                color: changeOpacity(theme.centerChannelColor, 0.72),
            },
        },
        itemContent: {
            padding: '0 0 0 16px',
        },
        issueTitle: {
            color: theme.centerChannelColor,
            lineHeight: 1.7,
            fontWeight: 'bold',
        },
        subtitle: {
            fontSize: '13px',
        },
        message: {
            width: '100%',
            overflowWrap: 'break-word',
            whiteSpace: 'pre-wrap',
        },
    };
});

export default ToDoIssues;
