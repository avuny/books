import { db } from "../../db.js"
import { runModeAccessBackfillCli } from "./role.mode-access.seed.js"

// Read-only unless --apply is passed. Prints the preflight report either way.
const code = await runModeAccessBackfillCli(db, process.argv.slice(2))
process.exit(code)
