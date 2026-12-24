import { defineConfig, mergeConfig } from "vitest/config"

import viteConfig from "./vite.config"

// jsdom for the component tests added with the plan price screen (#2095); everything else comes
// from vite.config.ts, so the `@/` alias and the React plugin behave exactly as they do in a build.
// A standalone config silently dropped both, and the app's existing tests that import through `@/`
// failed to resolve — which is why this merges rather than replaces.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      globals: true,
    },
  })
)
