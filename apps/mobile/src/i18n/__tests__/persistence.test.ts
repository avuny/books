import { describe, expect, it } from 'vitest';
import type { Locale } from '@avuny/i18n';
import {
  coerceStoredLocale,
  localeNeedsRestart,
  persistLocaleToStore,
  resolveStoredLocale,
  restoreLocaleFromStore,
  type LocaleStore,
} from '../persistence';

/** In-memory LocaleStore for tests — no SecureStore, no native code. */
function memoryStore(initial: unknown = undefined): LocaleStore {
  let value: unknown = initial;
  return {
    read: async () => value,
    write: async (locale: Locale) => {
      value = locale;
    },
  };
}

describe('coerceStoredLocale', () => {
  it('passes supported locales through', () => {
    expect(coerceStoredLocale('en')).toBe('en');
    expect(coerceStoredLocale('ar')).toBe('ar');
  });

  it('rejects anything else as "nothing stored"', () => {
    expect(coerceStoredLocale('fr')).toBeNull();
    expect(coerceStoredLocale('')).toBeNull();
    expect(coerceStoredLocale(null)).toBeNull();
    expect(coerceStoredLocale(undefined)).toBeNull();
    expect(coerceStoredLocale(42)).toBeNull();
    expect(coerceStoredLocale({ locale: 'ar' })).toBeNull();
  });
});

describe('resolveStoredLocale', () => {
  it('returns the stored locale when valid', () => {
    expect(resolveStoredLocale('ar')).toBe('ar');
  });

  it('falls back to en for anything else', () => {
    expect(resolveStoredLocale('xx')).toBe('en');
    expect(resolveStoredLocale(null)).toBe('en');
  });
});

describe('localeNeedsRestart', () => {
  it('is true only when the direction flips', () => {
    expect(localeNeedsRestart('en', 'ar')).toBe(true);
    expect(localeNeedsRestart('ar', 'en')).toBe(true);
    expect(localeNeedsRestart('en', 'en')).toBe(false);
    expect(localeNeedsRestart('ar', 'ar')).toBe(false);
  });
});

describe('restoreLocaleFromStore / persistLocaleToStore', () => {
  it('round-trips a locale through the store', async () => {
    const store = memoryStore();
    await persistLocaleToStore(store, 'ar');
    await expect(restoreLocaleFromStore(store)).resolves.toBe('ar');
  });

  it('returns null when nothing valid was stored', async () => {
    await expect(restoreLocaleFromStore(memoryStore())).resolves.toBeNull();
    await expect(
      restoreLocaleFromStore(memoryStore('fr')),
    ).resolves.toBeNull();
  });

  it('lets a storage failure propagate to the caller', async () => {
    const failing: LocaleStore = {
      read: async () => {
        throw new Error('store unavailable');
      },
      write: async () => {
        throw new Error('store unavailable');
      },
    };
    await expect(restoreLocaleFromStore(failing)).rejects.toThrow(
      'store unavailable',
    );
    await expect(persistLocaleToStore(failing, 'ar')).rejects.toThrow(
      'store unavailable',
    );
  });
});
