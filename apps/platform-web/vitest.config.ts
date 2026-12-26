import { resolve } from "node:path"

import { defineConfig, type UserConfig } from "vitest/config"

import viteConfig from "./vite.config"

// The app's tests need the same resolution the build has — the `@/` alias and the React plugin —
// plus jsdom for the component tests added with the plan price screen (#2095). A standalone config
// dropped the alias and three existing suites failed to resolve their imports, so this starts from
// `vite.config.ts` rather than replacing it.
//
// `@/api` is the generated client. The `Unit tests` job does not generate it, so a test that
// imports a component which imports it cannot resolve the specifier at all — `vi.mock` runs after
// resolution, so it cannot save that. Pointing `@/api` at a throwing stub keeps the graph
// resolvable and fails loudly if a test forgets to mock it (#2102). It has to be the *first*
// alias: the app's `@` entry matches `@/api` too, and the first match wins.
const root = import.meta.dirname

const appAlias = viteConfig.resolve?.alias
const aliasEntries = Array.isArray(appAlias)
  ? appAlias
  : Object.entries(appAlias ?? {}).map(([find, replacement]) => ({
      find,
      replacement,
    }))

const config: UserConfig = {
  ...viteConfig,
  resolve: {
    ...viteConfig.resolve,
    alias: [
      {
        find: /^@\/api$/,
        replacement: resolve(root, "src/test-support/api-stub.ts"),
      },
      ...aliasEntries,
    ],
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
}

export default defineConfig(config)
