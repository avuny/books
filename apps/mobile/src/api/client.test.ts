import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The real client throws without EXPO_PUBLIC_API_URL at import time;
// vi.hoisted runs before the imports below are evaluated.
vi.hoisted(() => {
  process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com/api';
});

import i18n from '../i18n';
import { apiClient, setAuthToken } from './client';

/**
 * #1286: the server owns the workspace destination labels behind
 * the mobile More rows and localises them from Accept-Language
 * (workspace route -> getRequestLocale -> label.ar/label.en).
 * Web sends the header; mobile sent none, so an Arabic session
 * got English row labels. The client must send the app language
 * on every request, read per request so a switch applies at once.
 */
describe('api client language header (#1286)', () => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    json: async () => ({}),
  }));

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    setAuthToken(null);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await i18n.changeLanguage('en');
  });

  function sentHeaders(): Record<string, string> {
    const call = fetchMock.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string> },
    ];
    return call[1].headers;
  }

  it('sends Accept-Language: ar in an Arabic session', async () => {
    await i18n.changeLanguage('ar');
    await apiClient.get('/organizations/org-1/workspace?platform=mobile');
    expect(sentHeaders()['Accept-Language']).toBe('ar');
  });

  it('sends Accept-Language: en in an English session', async () => {
    await i18n.changeLanguage('en');
    await apiClient.get('/organizations/org-1/workspace?platform=mobile');
    expect(sentHeaders()['Accept-Language']).toBe('en');
  });

  it('normalises a regional tag to a supported locale', async () => {
    await i18n.changeLanguage('ar-EG');
    await apiClient.post('/organizations/org-1/items', {});
    expect(sentHeaders()['Accept-Language']).toBe('ar');
  });

  it('keeps the auth header alongside the language header', async () => {
    await i18n.changeLanguage('ar');
    setAuthToken('test-token');
    await apiClient.get('/organizations/org-1/workspace?platform=mobile');
    expect(sentHeaders().Authorization).toBe('Bearer test-token');
    expect(sentHeaders()['Accept-Language']).toBe('ar');
  });
});
