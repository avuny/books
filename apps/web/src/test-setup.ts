// Unit-test setup for apps/web (#1893). One line, the same one `packages/ui` uses.
// Loaded for every test file through the `test.setupFiles` entry in vite.config.ts; the DOM
// matchers it registers are inert in the default `node` environment, so the existing
// `renderToString` suites are unaffected.
import "@testing-library/jest-dom/vitest"
