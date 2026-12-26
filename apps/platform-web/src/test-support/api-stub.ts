// Stands in for the generated API client in tests (#2102).
//
// `@/api` is produced by `orval` from the platform server's OpenAPI document. The app's own
// `typecheck` and `build` scripts generate it first, but the `Unit tests` job does not, so a test
// that imports a component which imports `@/api` fails to resolve in CI before any mock can apply:
// Vite resolves the specifier before `vi.mock` replaces the module.
//
// `vitest.config.ts` therefore points `@/api` at this file. Nothing here is ever called — a test
// that needs the client mocks `@/api` with its own fakes — and the throw is deliberate, so a test
// that forgets to mock fails loudly instead of silently getting an empty client.
const message =
  "The generated API client is not available in tests. Mock `@/api` in the test that needs it " +
  "(see plan-editor.test.tsx), or run `pnpm api:generate` before a test that imports it for real."

export const apiStubUnavailable = () => {
  throw new Error(message)
}

export default new Proxy(
  {},
  {
    get: () => apiStubUnavailable(),
  }
)
