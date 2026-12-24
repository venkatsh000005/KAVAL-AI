import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { dictionaries, Locale, localeNames, TranslationKey } from './dictionary';

/**
 * Interface language.
 *
 * A single provider owns the locale so that navigation, headings, labels,
 * validation strings, empty states and dialogs all switch together. Complaint
 * and evidence text is never routed through here — the original wording of a
 * record is preserved exactly as entered.
 */

const STORAGE_KEY = 'kaval.locale';

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  isTamil: boolean;
  /** Locale tag suitable for Intl formatters. */
  intlLocale: string;
}

const I18nContext = createContext<I18nValue | null>(null);

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === 'ta' || stored === 'en') return stored;
  // Fall back to the browser preference only when it is clearly Tamil.
  return window.navigator.language?.toLowerCase().startsWith('ta') ? 'ta' : 'en';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Storage can be blocked in hardened browser profiles; language still works for the session.
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);
  const toggleLocale = useCallback(
    () => setLocaleState((current) => (current === 'en' ? 'ta' : 'en')),
    [],
  );

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      const table = dictionaries[locale] ?? dictionaries.en;
      let value: string = table[key] ?? dictionaries.en[key] ?? key;
      if (vars) {
        for (const [name, replacement] of Object.entries(vars)) {
          value = value.split(`{${name}}`).join(String(replacement));
        }
      }
      return value;
    },
    [locale],
  );

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t,
      isTamil: locale === 'ta',
      intlLocale: locale === 'ta' ? 'ta-IN' : 'en-IN',
    }),
    [locale, setLocale, toggleLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}

export { localeNames };
export type { TranslationKey, Locale };
