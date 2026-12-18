import { useTranslation } from 'react-i18next';
import { getDirection, isLocale, type Locale } from '@avuny/i18n';
import { setLocale } from './index';

/**
 * Current locale for containers. Re-renders on language change via
 * react-i18next. Containers use this (or useTranslation directly) and
 * pass already-translated copy down to pure views.
 */
export function useLocale(): {
  locale: Locale;
  direction: 'ltr' | 'rtl';
  isRTL: boolean;
  setLocale: (locale: Locale) => Promise<{ directionChanged: boolean }>;
} {
  const { i18n } = useTranslation();
  const locale: Locale = isLocale(i18n.language) ? i18n.language : 'en';
  const direction = getDirection(locale);
  return { locale, direction, isRTL: direction === 'rtl', setLocale };
}
