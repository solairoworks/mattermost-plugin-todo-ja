import React, {Component} from 'react';
import PropTypes from 'prop-types';
import AsyncSelect from 'react-select/async';
import {useSelector} from 'react-redux';
import {getCurrentUserId} from 'mattermost-redux/selectors/entities/users';
import {components, CSSObjectWithLabel, ControlProps, OptionProps} from 'react-select';

import {
    getColorStyles,
    getDescription,
    getProfilePicture,
} from '../../utils';

import {useTranslate} from '../../i18n';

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
    value: UserOption | null;
    onChange: (user: UserOption | null) => void;
    placeholder: string;
    loadOptions: (inputValue: string, callback: (options: UserOption[]) => void) => void;
    theme: Theme;
    siteURL?: string;
    isDisabled?: boolean;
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
            <span style={{fontWeight: 600, marginRight: '6px'}}>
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
                    }}
                >
                    {description}
                </span>
            )}
        </div>
    );
};

export default class AutocompleteSelector extends Component<Props> {
    static propTypes = {
        value: PropTypes.object,
        onChange: PropTypes.func.isRequired,
        placeholder: PropTypes.string.isRequired,
        loadOptions: PropTypes.func.isRequired,
        theme: PropTypes.object.isRequired,
        siteURL: PropTypes.string,
        isDisabled: PropTypes.bool,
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

    renderOption = (optionProps: OptionProps<UserOption, false>) => {
        const colorStyles = getColorStyles(this.props.theme);
        const optionStyles = {
            styles: {
                option: (base: CSSObjectWithLabel, state: OptionProps<UserOption, false>) => ({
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

    handleSelectChange = (selected: UserOption | null) => {
        if (typeof this.props.onChange === 'function') {
            this.props.onChange(selected || null);
        }
    };

    render() {
        const {value, placeholder, loadOptions, theme, isDisabled} = this.props;
        const colorStyles = getColorStyles(theme);

        return (
            <AsyncSelect
                cacheOptions={true}
                defaultOptions={true}
                isClearable={true}
                isDisabled={isDisabled}
                value={value || null}
                onChange={this.handleSelectChange}
                loadOptions={loadOptions}
                getOptionValue={this.getOptionValue}
                getOptionLabel={this.getOptionLabel}
                formatOptionLabel={this.formatOptionLabel}
                components={{Option: this.renderOption}}
                placeholder={placeholder}
                styles={{
                    control: (base: CSSObjectWithLabel, state: ControlProps<UserOption, false>) => ({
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
