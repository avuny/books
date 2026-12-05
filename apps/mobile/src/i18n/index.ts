import { I18nManager } from 'react-native';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { defaultLocale, isLocale, type Locale } from '@avuny/i18n';
import { isRtlLocale } from './locale';
import { secureLocaleStore } from './locale-store';
import {
  localeNeedsRestart,
  persistLocaleToStore,
  restoreLocaleFromStore,
  type LocaleStore,
} from './persistence';
import { resources } from './resources';

/**
 * i18n. Locales live in @avuny/contracts, exactly like web
 * (apps/web/src/i18n/resources.ts) — see ./resources.ts, which mirrors
 * web's namespace list and adds the `sync` namespace the mobile sync UI
 * needs. Mobile adds no new locale keys without a contracts change.
 * No hard-coded strings.
 *
 * RTL: whenever the language changes, I18nManager is switched to match
 * ('ar' -> RTL, 'en' -> LTR). Note the React Native caveat: forceRTL
 * only takes full effect after the app reloads — layout already
 * rendered stays in the old direction until then. All components use
 * start/end utilities and flex-row (which flips under RTL), so a
 * reload is the only step missing, not a layout rewrite.
 *
 * Reload: there is no reload API in this app — no expo-updates and
 * no restart library, and adding one needs a new native dependency
 * plus its config plugin, so it is out of scope here. Instead
 * `setLocale` reports `directionChanged`, and the language selector
 * (More screen) shows a restart notice when it flips: the strings
 * switch immediately, the layout direction applies on the next cold
 * start. The persisted locale (below) makes that restart land on
 * the language the user picked instead of resetting to English.
 *
 * Persistence: the choice is stored in expo-secure-store via
 * ./locale-store.ts (see ./persistence.ts for why SecureStore is
 * the store) and restored by `restoreLocale()`, which AppProviders
 * awaits before the first content render. A storage failure never
 * blocks the language switch or the first render — it just falls
 * back to the default locale.
 */
function applyRtl(locale: string): void {
  const rtl = isRtlLocale(locale);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  }
}

void i18n.use(initReactI18next).init({
  defaultNS: 'common',
  fallbackLng: defaultLocale,
  interpolation: { escapeValue: false },
  lng: defaultLocale,
  ns: Object.keys(resources.en),
  resources,
  returnNull: false,
});

// Apply the direction for the initial locale, then on every change.
applyRtl(i18n.language);
i18n.on('languageChanged', applyRtl);

/**
 * Switch locale ('en' | 'ar'). Unknown values are ignored. The RTL
 * direction is applied by the languageChanged listener above; the
 * layout itself flips after a restart (see the reload note above).
 * The choice is persisted first, best-effort: a storage failure is
 * swallowed so switching language never fails because the store did.
 * Returns whether the switch flips the layout direction, so the
 * caller can show a restart notice.
 */
export async function setLocale(
  locale: Locale,
): Promise<{ directionChanged: boolean }> {
  if (!isLocale(locale)) return { directionChanged: false };
  const previous = getLocale();
  try {
    await persistLocaleToStore(secureLocaleStore, locale);
  } catch {
    // Persistence is best-effort; the switch itself still applies.
  }
  await i18n.changeLanguage(locale);
  return { directionChanged: localeNeedsRestart(previous, locale) };
}

/**
 * Restore the persisted locale before the first content render
 * (called by AppProviders). Returns the effective locale. Never
 * throws: a missing/invalid value or a storage failure resolves to
 * the default locale.
 */
export async function restoreLocale(
  store: LocaleStore = secureLocaleStore,
): Promise<Locale> {
  try {
    const stored = await restoreLocaleFromStore(store);
    if (stored !== null && stored !== getLocale()) {
      await i18n.changeLanguage(stored);
    }
    return getLocale();
  } catch {
    return getLocale();
  }
}

export function getLocale(): Locale {
  return isLocale(i18n.language) ? i18n.language : defaultLocale;
}

export { resources } from './resources';
export type { Locale } from './resources';

export default i18n;
