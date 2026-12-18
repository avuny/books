/**
 * Vitest setup (F-1). `src/api/client.ts` throws at import time when
 * `EXPO_PUBLIC_API_URL` is unset, so a bare `pnpm test` / `npx vitest
 * run` on a fresh checkout failed 20/40 suites before any test ran.
 * The harness supplies the same local default the QA run used
 * (`http://localhost:3000/api` — the `/api` prefix is required, see
 * `src/api/client.ts`); a value already set in the environment wins,
 * so CI can point the tests at a real server without touching this
 * file. This only affects tests — the app itself still requires the
 * variable (see `.env.example`).
 */
if (!process.env.EXPO_PUBLIC_API_URL) {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000/api';
}
