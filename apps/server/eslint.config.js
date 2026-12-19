import { config as baseConfig } from "@avuny/eslint-config/base";

/**
 * The shared base config, which is what the packages in this repo use.
 *
 * This app has declared `eslint` and a `lint: eslint .` script without an `eslint.config.*` for
 * as long as the script has existed, so every invocation exited 2 before reading a file. No CI
 * job ran lint, so nobody saw it (#1462); when one finally did, this was one of the three
 * packages that reported "could not run" (#1783).
 *
 * This config makes the script run. It does not make the app lint-clean: the first run reports a
 * number over ~2000 source files, and what to do about that number — adopt the shared rules as
 * they are, narrow them for the server, or fix by rule — is a decision about how the server code
 * should look, not a formatting pass. The lint step is report-only until that decision is made,
 * so this changes what is visible and nothing about what blocks a merge.
 */
export default [
    ...baseConfig,
    {
        ignores: ["dist/**", "coverage/**", "openapi/**", ".wrangler/**", "drizzle/**"],
    },
];
