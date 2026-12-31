// Added in this fork: the look shared by the selectors of the assignee popup.

import {CSSObjectWithLabel, StylesConfig} from 'react-select';
import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {getColorStyles} from '../../utils';

export function getSelectStyles<Option, IsMulti extends boolean>(theme: Record<string, string>): StylesConfig<Option, IsMulti> {
    const colorStyles = getColorStyles(theme);
    const textColor = (base: CSSObjectWithLabel) => ({...base, color: theme.centerChannelColor});

    return {
        control: (base, state) => ({
            ...base,
            backgroundColor: theme.centerChannelBg,
            color: theme.centerChannelColor,
            borderColor: state.isFocused ? theme.buttonBg : colorStyles.neutral30,
            boxShadow: state.isFocused ? `0 0 0 1px ${theme.buttonBg}` : 'none',
            '&:hover': {
                borderColor: theme.buttonBg,
            },
        }),
        menu: (base) => ({
            ...base,
            backgroundColor: theme.centerChannelBg,
            color: theme.centerChannelColor,
            zIndex: 9999,
        }),
        option: (base, state) => ({
            ...base,
            backgroundColor: state.isFocused ? changeOpacity(theme.buttonBg, 0.16) : 'transparent',
            color: colorStyles.neutral90,
            cursor: state.isDisabled ? 'default' : 'pointer',
            opacity: state.isDisabled ? 0.64 : 1,
            '&:active': {
                backgroundColor: changeOpacity(theme.buttonBg, 0.24),
            },
        }),
        multiValue: (base) => ({
            ...base,
            alignItems: 'center',
            borderRadius: 14,
            backgroundColor: changeOpacity(theme.centerChannelColor, 0.08),
        }),
        multiValueLabel: textColor,
        multiValueRemove: (base) => ({
            ...base,
            borderRadius: 14,
            color: theme.centerChannelColor,
        }),
        singleValue: textColor,
        input: textColor,
    };
}
