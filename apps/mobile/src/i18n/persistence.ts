import { defaultLocale, isLocale, type Locale } from '@avuny/i18n';
import { directionForLocale } from './locale';

/**
 * Locale persistence — pure helpers. No React Native import here so
 * vitest can test this module without native mocks; the durable
 * store is injected (see ./locale-store.ts for the SecureStore
 * adapter, ./index.ts for the wiring).
 *
 * Store choice: expo-secure-store, via the existing
 * `src/lib/auth/secure-store.ts` wrapper. It is the only durable
 * async store already wired in the app — there is no AsyncStorage
 * and no file-system dependency, and a SQLite row would not work
 * here: `runMigrations()` has no call sites, so a new table would
 * not exist when the locale is restored before first render. A
 * locale preference is not a secret, but SecureStore is per-device
 * durable storage and the preference must survive a cold start
 * (and the restart that applies an RTL flip).
 */

/** SecureStore key for the persisted locale. */
export const LOCALE_STORE_KEY = 'avuny.locale';

/** Minimal durable store the persistence helpers work against. */
export interface LocaleStore {
  read(): Promise<unknown>;
  write(locale: Locale): Promise<void>;
}

/**
 * Coerce a stored value to a supported locale. Returns null when
 * nothing was stored or the value is not a supported locale, so the
 * caller falls back to the default instead of crashing on bad data.
 */
export function coerceStoredLocale(value: unknown): Locale | null {
  return isLocale(value) ? value : null;
}

/** Stored value (or nothing stored) resolved to an effective locale. */
export function resolveStoredLocale(value: unknown): Locale {
  return coerceStoredLocale(value) ?? defaultLocale;
}

/** True when switching locales flips the layout direction. */
export function localeNeedsRestart(previous: Locale, next: Locale): boolean {
  return directionForLocale(previous) !== directionForLocale(next);
}

/**
 * Read the persisted locale. Returns null when nothing valid was
 * stored. Lets storage errors propagate — the caller (`restoreLocale`
 * in ./index.ts) treats a failed read as "no stored locale".
 */
export async function restoreLocaleFromStore(
  store: LocaleStore,
): Promise<Locale | null> {
  return coerceStoredLocale(await store.read());
}

/** Persist the locale choice. Lets storage errors propagate. */
export async function persistLocaleToStore(
  store: LocaleStore,
  locale: Locale,
): Promise<void> {
  await store.write(locale);
}
