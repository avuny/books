/**
 * generate-barrel.ts  (packages/contracts)
 *
 * Auto-generates two things whenever a module folder is added/removed:
 *
 *  1. src/index.ts  — re-exports every public module's index.js
 *  2. package.json  — keeps the "exports" map in sync, with the
 *                     correct condition order: types → import → default
 *
 * A module is any sub-directory of src/ that:
 *   - is NOT listed in EXCLUDED_DIRS_BARREL  (barrel exclusions)
 *   - is NOT listed in EXCLUDED_DIRS_EXPORTS (exports exclusions)
 *   - contains an index.ts file
 *
 * Usage:
 *   tsx ./scripts/generate-barrel.ts
 *   tsx ./scripts/generate-barrel.ts --watch
 */
export {};
//# sourceMappingURL=generate-barrel.d.ts.map