import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

/**
 * i18n. Locales live in @avuny/contracts, exactly like web
 * (apps/web/src/i18n/resources.ts). No hard-coded strings.
 * Mobile adds no new locale keys without a contracts change.
 * RTL: use I18nManager.isRTL / forceRTL per locale, and
 * start/end utilities — never left/right.
 * Scaffold only: resources are wired in Phase 1 from contracts.
 */
void i18n.use(initReactI18next).init({
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  lng: 'en',
  resources: {},
});

export default i18n;
