import { defineConfig } from "vitest/config"

// The app's tests are a mix of pure helpers and, since the plan price screen (#2095), rendered
// components. jsdom is the environment for the second kind; a pure test does not notice it.
export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
  },
})
