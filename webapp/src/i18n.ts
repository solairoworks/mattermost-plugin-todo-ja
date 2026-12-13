import React from 'react';
import {connect, useSelector} from 'react-redux';

import en from '../i18n/en.json';
import ja from '../i18n/ja.json';

export type SupportedLocale = 'en' | 'ja';
export type TranslationValues = Record<string, string | number>;
export type TranslateFunc = (id: string, values?: TranslationValues) => string;

const translations: Record<SupportedLocale, Record<string, string>> = {
    en,
    ja,
};

interface MinimalStore {
    getState: () => unknown;
}

let pluginStore: MinimalStore | null = null;

export function setI18nStore(store: MinimalStore): void {
    pluginStore = store;
}

export function getLocaleFromState(state?: unknown): SupportedLocale {
    const s = state as {
        entities?: {
            users?: {
                currentUserId?: string;
                profiles?: Record<string, {locale?: string}>;
            };
        };
    } | undefined;

    const currentUserId = s?.entities?.users?.currentUserId;
    let userLocale: string | undefined;
    if (currentUserId) {
        userLocale = s?.entities?.users?.profiles?.[currentUserId]?.locale;
    }

    if (userLocale) {
        return userLocale === 'ja' ? 'ja' : 'en';
    }

    if (typeof navigator !== 'undefined' && navigator.language?.startsWith('ja')) {
        return 'ja';
    }

    return 'en';
}

export function getCurrentLocale(): SupportedLocale {
    if (pluginStore) {
        return getLocaleFromState(pluginStore.getState());
    }
    return getLocaleFromState();
}

export function translate(locale: SupportedLocale, id: string, values?: TranslationValues): string {
    const dict = translations[locale] || translations.en;
    let message = dict[id] ?? translations.en[id] ?? id;

    if (values) {
        Object.entries(values).forEach(([key, val]) => {
            message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), String(val));
        });
    }

    return message;
}

export const t: TranslateFunc = (id: string, values?: TranslationValues): string => {
    return translate(getCurrentLocale(), id, values);
};

export function useTranslate(): TranslateFunc {
    const locale = useSelector(getLocaleFromState);
    return React.useCallback(
        (id: string, values?: TranslationValues) => translate(locale, id, values),
        [locale],
    );
}

export interface InjectedI18nProps {
    locale: SupportedLocale;
    t: TranslateFunc;
}

export function withI18n<P extends InjectedI18nProps>(
    Component: React.ComponentType<P>,
): React.ComponentType<Omit<P, keyof InjectedI18nProps>> {
    const mapStateToProps = (state: unknown): InjectedI18nProps => {
        const locale = getLocaleFromState(state);
        return {
            locale,
            t: (id: string, values?: TranslationValues) => translate(locale, id, values),
        };
    };

    return connect(mapStateToProps)(Component as React.ComponentType<unknown>) as unknown as React.ComponentType<Omit<P, keyof InjectedI18nProps>>;
}