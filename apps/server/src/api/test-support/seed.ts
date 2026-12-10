import { loadTestEnv } from "./env.js"

/**
 * `pnpm --filter @avuny/books-server seed:test`
 *
 * The capture jobs reset the test database and then photograph screens that read reference data.
 * The reset writes the schema and the migrations, not the data, so a screen that needs a Business
 * Application version has nothing to show: a version can only be published against a current app
 * catalog snapshot, and the snapshot is written by the seed. This runs that seed against the same
 * test database the reset used, with the same test-only secrets, so the capture environment looks
 * like a database that has had its reference data loaded rather than one that has just been wiped.
 *
 * `loadTestEnv()` has to run before anything imports `config`, which is why the seed is imported
 * dynamically rather than at the top of the file.
 */
loadTestEnv()
await import("../seed.js")
