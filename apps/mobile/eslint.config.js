import { config as baseConfig } from "@avuny/eslint-config/base";

/**
 * The shared base config, which is what the packages in this repo use.
 *
 * This app has declared `eslint` and a `lint: eslint .` script without an `eslint.config.*`, so
 * every invocation exited 2 before reading a file. No CI job ran lint, so nobody saw it (#1462);
 * when one did, this was one of the three packages that reported "could not run" (#1783).
 *
 * One thing to watch on the first run: this app is the only one on eslint 10 (`^10`), while the
 * shared config and every other package are on eslint 9. If the shared config does not load under
 * 10, the report says so and the fix is to align the major or give this app its own config —
 * which is a decision, not something to guess at here. The lint step is report-only either way.
 */
export default [
    ...baseConfig,
    {
        ignores: ["dist/**", "coverage/**", ".expo/**", "android/**", "ios/**"],
    },
];
