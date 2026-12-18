import { defaultLocale, getDirection, isLocale, type Locale } from '@avuny/i18n';

/**
 * Pure locale helpers. No React Native import here so vitest can test
 * this module without native mocks. The I18nManager side effect lives
 * in ./index.ts; this file only decides what should happen.
 */

/** Coerce an unknown value to a supported locale, falling back to 'en'. */
export function coerceLocale(value: unknown): Locale {
  return isLocale(value) ? value : defaultLocale;
}

/** True when the locale reads right-to-left ('ar'). */
export function isRtlLocale(value: unknown): boolean {
  return isLocale(value) && getDirection(value) === 'rtl';
}

/** 'ltr' for 'en', 'rtl' for 'ar'; 'ltr' for anything unsupported. */
export function directionForLocale(value: unknown): 'ltr' | 'rtl' {
  return isRtlLocale(value) ? 'rtl' : 'ltr';
}
