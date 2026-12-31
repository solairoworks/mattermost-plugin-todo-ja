import React, {Component} from 'react';
import PropTypes from 'prop-types';
import AsyncSelect from 'react-select/async';
import {useSelector} from 'react-redux';
import {getCurrentUserId} from 'mattermost-redux/selectors/entities/users';
import {components, CSSObjectWithLabel, ControlProps, OptionProps} from 'react-select';
import {changeOpacity} from 'mattermost-redux/utils/theme_utils';

import {
    getColorStyles,
    getDescription,
    getProfilePicture,
} from '../../utils';

import {useTranslate} from '../../i18n';

import {TaskCountLine} from './task_count';
import {useUserDisplayName} from './user_display_name';

export type UserOption = {
    id: string;
    username: string;
    first_name?: string;
    last_name?: string;
    nickname?: string;
    position?: string;
    last_picture_update?: number;
};

export type Theme = Record<string, string>;

export type Props = {

    // A list of users when isMulti is set (added in this fork), otherwise one user or null.
    value: UserOption | UserOption[] | null;

    // Receives what value holds: a list of users when isMulti is set, otherwise one user or null.
    onChange: (selected: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
    isMulti?: boolean;
    maxSelected?: number;
    placeholder: string;
    loadOptions: (inputValue: string, callback: (options: UserOption[]) => void) => void;
    theme: Theme;
    siteURL?: string;
    isDisabled?: boolean;
    autoFocus?: boolean;
    inputId?: string;
};

type OptionRowProps = {
    user: UserOption;
    siteURL?: string;
    isSelected?: boolean;
    colorStyles: ReturnType<typeof getColorStyles>;
};

const AvatarBadge = ({user, siteURL, colorStyles}: {user: UserOption; siteURL?: string; colorStyles: ReturnType<typeof getColorStyles>}) => {
    const [imgFailed, setImgFailed] = React.useState(false);
    const pictureUrl = getProfilePicture(user, siteURL);
    const initial = (user?.username || user?.first_name || '?').charAt(0).toUpperCase();

    if (pictureUrl && !imgFailed) {
        return (
            <img
                className='more-modal__image'
                width='22'
                height='22'
                src={pictureUrl}
                alt={user.username}
                onError={() => setImgFailed(true)}
                style={{
                    borderRadius: '50%',
                    marginRight: '8px',
                    objectFit: 'cover',
                    flexShrink: 0,
                    pointerEvents: 'none',
                }}
            />
        );
    }

    return (
        <span
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '22px',
                height: '22px',
                borderRadius: '50%',
                marginRight: '8px',
                fontSize: '11px',
                fontWeight: 700,
                flexShrink: 0,
                pointerEvents: 'none',
                backgroundColor: colorStyles.neutral30,
                color: colorStyles.neutral90,
            }}
        >
            {initial}
        </span>
    );
};

// useSelectorLabel returns the name shown in the selector: "@username" when the
// display name is the username, and "Me (...)" for the current user.
const useSelectorLabel = (user: UserOption) => {
    const t = useTranslate();
    const currentUserId = useSelector(getCurrentUserId);
    const displayName = useUserDisplayName(user);
    const showUsernameOnly = displayName === user.username;
    const name = showUsernameOnly ? `@${user.username}` : displayName;
    const label = user.id && user.id === currentUserId ? t('todo.user_selector.self', {name}) : name;
    return {label, showUsernameOnly};
};

const SelectedUserLabel = ({user}: {user: UserOption}) => {
    const {label} = useSelectorLabel(user);
    return <span>{label}</span>;
};

const OptionRow = ({user, siteURL, isSelected, colorStyles}: OptionRowProps) => {
    const {label, showUsernameOnly} = useSelectorLabel(user);

    // When the display name is the username, show it as "@username" and keep only the position as description.
    const description = showUsernameOnly ? (user.position || '') : getDescription(user);

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                padding: '4px 8px',
                pointerEvents: 'none',
                color: isSelected ? colorStyles.color : colorStyles.neutral90,
            }}
        >
            <AvatarBadge
                user={user}
                siteURL={siteURL}
                colorStyles={colorStyles}
            />
            <div style={{minWidth: 0}}>
                <div style={{display: 'flex', alignItems: 'center'}}>
                    <span
                        style={{
                            fontWeight: 600,
                            marginRight: '6px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {label}
                    </span>
                    {description && (
                        <span
                            style={{
                                fontSize: '12px',
                                color: colorStyles.neutral30,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',

                                // The position is cut off before the name.
                                flexShrink: 9999,
                            }}
                        >
                            {description}
                        </span>
                    )}
                </div>
                <TaskCountLine userID={user.id}/>
            </div>
        </div>
    );
};

export default class AutocompleteSelector extends Component<Props> {
    static propTypes = {
        value: PropTypes.oneOfType([PropTypes.object, PropTypes.array]),
        isMulti: PropTypes.bool,
        maxSelected: PropTypes.number,
        onChange: PropTypes.func.isRequired,
        placeholder: PropTypes.string.isRequired,
        loadOptions: PropTypes.func.isRequired,
        theme: PropTypes.object.isRequired,
        siteURL: PropTypes.string,
        isDisabled: PropTypes.bool,
        autoFocus: PropTypes.bool,
        inputId: PropTypes.string,
    };

    getOptionValue = (option: UserOption) => (option ? option.id : '');

    getOptionLabel = (option: UserOption) => (option && option.username ? `@${option.username}` : '');

    formatOptionLabel = (option: UserOption, {context}: {context: string}) => {
        const colorStyles = getColorStyles(this.props.theme);
        if (context === 'value') {
            return (
                <div style={{display: 'flex', alignItems: 'center', pointerEvents: 'none'}}>
                    <AvatarBadge
                        user={option}
                        siteURL={this.props.siteURL}
                        colorStyles={colorStyles}
                    />
                    <SelectedUserLabel user={option}/>
                </div>
            );
        }

        return (
            <OptionRow
                user={option}
                siteURL={this.props.siteURL}
                colorStyles={colorStyles}
            />
        );
    };

    renderOption = (optionProps: OptionProps<UserOption, boolean>) => {
        const colorStyles = getColorStyles(this.props.theme);
        const optionStyles = {
            styles: {
                option: (base: CSSObjectWithLabel, state: OptionProps<UserOption, boolean>) => ({
                    ...base,
                    backgroundColor: state.isFocused ? colorStyles.neutral30 : 'transparent',
                    color: colorStyles.neutral90,
                    cursor: 'pointer',
                }),
            },
        };
        return (
            <components.Option
                {...optionProps}
                {...optionStyles}
            >
                <OptionRow
                    user={optionProps.data}
                    siteURL={this.props.siteURL}
                    isSelected={optionProps.isSelected}
                    colorStyles={colorStyles}
                />
            </components.Option>
        );
    };

    handleSelectChange = (selected: UserOption | readonly UserOption[] | null) => {
        if (typeof this.props.onChange !== 'function') {
            return;
        }
        if (this.props.isMulti) {
            this.props.onChange(Array.isArray(selected) ? [...selected] : []);
        } else {
            this.props.onChange(selected || null);
        }
    };

    // No more users can be picked once the limit is reached.
    isOptionDisabled = () => {
        const {isMulti, value, maxSelected} = this.props;
        return Boolean(isMulti && maxSelected && Array.isArray(value) && value.length >= maxSelected);
    };

    render() {
        const {value, placeholder, loadOptions, theme, isDisabled, isMulti, autoFocus, inputId} = this.props;
        const colorStyles = getColorStyles(theme);

        return (
            <AsyncSelect
                autoFocus={Boolean(autoFocus)}
                inputId={inputId}
                cacheOptions={true}
                defaultOptions={true}
                isClearable={true}
                isDisabled={isDisabled}
                isMulti={Boolean(isMulti)}
                isOptionDisabled={this.isOptionDisabled}
                value={value || null}
                onChange={this.handleSelectChange}
                loadOptions={loadOptions}
                getOptionValue={this.getOptionValue}
                getOptionLabel={this.getOptionLabel}
                formatOptionLabel={this.formatOptionLabel}
                components={{Option: this.renderOption}}
                placeholder={placeholder}
                styles={{
                    control: (base: CSSObjectWithLabel, state: ControlProps<UserOption, boolean>) => ({
                        ...base,
                        backgroundColor: theme.centerChannelBg,
                        color: theme.centerChannelColor,
                        borderColor: state.isFocused ? theme.buttonBg : colorStyles.neutral30,
                        boxShadow: state.isFocused ? `0 0 0 1px ${theme.buttonBg}` : 'none',
                        '&:hover': {
                            borderColor: theme.buttonBg,
                        },
                    }),
                    menu: (base: CSSObjectWithLabel) => ({
                        ...base,
                        backgroundColor: theme.centerChannelBg,
                        color: theme.centerChannelColor,
                        zIndex: 9999,
                    }),
                    multiValue: (base: CSSObjectWithLabel) => ({
                        ...base,
                        alignItems: 'center',
                        borderRadius: 14,
                        backgroundColor: changeOpacity(theme.centerChannelColor, 0.08),
                    }),
                    multiValueLabel: (base: CSSObjectWithLabel) => ({
                        ...base,
                        color: theme.centerChannelColor,
                    }),
                    multiValueRemove: (base: CSSObjectWithLabel) => ({
                        ...base,
                        borderRadius: 14,
                        color: theme.centerChannelColor,
                    }),
                    singleValue: (base: CSSObjectWithLabel) => ({
                        ...base,
                        color: theme.centerChannelColor,
                    }),
                    input: (base: CSSObjectWithLabel) => ({
                        ...base,
                        color: theme.centerChannelColor,
                    }),
                }}
            />
        );
    }
}
