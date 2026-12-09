import type { Locale } from '@avuny/i18n';
import { secureStore } from '../lib/auth/secure-store';
import { LOCALE_STORE_KEY, type LocaleStore } from './persistence';

/**
 * SecureStore-backed locale store (see ./persistence.ts for why
 * SecureStore is the store). Kept in its own module so the pure
 * persistence helpers — and their tests — never import the native
 * SecureStore module.
 */
export const secureLocaleStore: LocaleStore = {
  read: () => secureStore.get(LOCALE_STORE_KEY),
  write: (locale: Locale) => secureStore.set(LOCALE_STORE_KEY, locale),
};
