/**
 * Every route a pull request adds needs a screenshot in the UI capture artifact, or a written
 * reason why not.
 *
 * Why this exists: `apps/web/e2e/captures/capture-list.ts` is a hand-maintained list of screens, and
 * it lags the routes silently. #965 added `/organization/$orgId/workspace`, the capture job stayed
 * green, and the artifact held images of the dashboard, modules and features screens instead. A
 * reviewer could have approved a screen nobody had photographed, which is worse than a missing
 * capture.
 *
 * What it checks: the routes in `src/routeTree.gen.ts` at this commit, minus the routes at the base
 * commit, must each have an entry in the capture list or an explicit `NOT_CAPTURED` entry with a
 * reason. Routes that existed before the pull request are not this check's business: the app has
 * more screens than the artifact photographs, and failing on that backlog would fail every run.
 *
 * `--surfaces` closes the other half of that hole (#1385): a change to an existing screen that was
 * never photographed is invisible to a route diff. It judges the `.tsx` surfaces this change adds or
 * modifies, and fails when one has no `covers:` entry and no `UNPHOTOGRAPHED` reason. Modified files
 * are judged only inside a feature directory that already declares `covers` globs, so a mapped module
 * cannot gain an unphotographed screen while an unmapped module stays backlog rather than a red run.
 *
 * The parsing lives in `src/lib/capture-coverage.ts`, and this file is only the CLI around it. That
 * split is not tidiness: the unit test imports the parsers, so anything in this file is pulled into
 * the app's TypeScript program, and the app's tsconfig has no Node types. Keeping the file reads and
 * the git call here leaves the tested logic where `tsc -b` can check it and keeps `node:fs` out of
 * the app build.
 *
 * Usage:
 *   node --experimental-strip-types scripts/capture-coverage.ts --base origin/dev
 *   node --experimental-strip-types scripts/capture-coverage.ts --surfaces --base origin/dev
 *   node --experimental-strip-types scripts/capture-coverage.ts --all
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import {
  capturesFrom,
  coversFrom,
  routesFrom,
  uncovered,
  uncoveredSurfaces,
  unphotographedFrom,
} from "../src/lib/capture-coverage.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROUTE_TREE = resolve(HERE, "../src/routeTree.gen.ts")
const CAPTURE_LIST = resolve(HERE, "../e2e/captures/capture-list.ts")
// The exemptions stay beside the tests that ignore them, so they are read from the capture file.
const CAPTURE_FILE = resolve(HERE, "../e2e/captures/ui.capture.ts")

const gitShow = (ref: string, path: string): string => {
  const relative = path.slice(resolve(HERE, "../../..").length + 1)
  return execFileSync("git", ["show", `${ref}:${relative}`], {
    encoding: "utf8",
  })
}

/** The files a change adds or modifies under `apps/web/src`, as paths relative to it. */
const changedSurfaces = (ref: string, filter: "A" | "M"): string[] =>
  execFileSync(
    "git",
    // `:(top)` because this runs from apps/web: a bare pathspec resolves against the cwd and matches
    // nothing, which reads as "no files changed" instead of as a mistake.
    [
      "diff",
      "--name-only",
      `--diff-filter=${filter}`,
      `${ref}...HEAD`,
      "--",
      ":(top)apps/web/src",
    ],
    { encoding: "utf8" }
  )
    .split("\n")
    .filter(Boolean)
    .map((path) => path.replace(/^apps\/web\/src\//, ""))

const main = () => {
  const args = process.argv.slice(2)
  const all = args.includes("--all")
  const surfaces = args.includes("--surfaces")
  const baseIndex = args.indexOf("--base")
  const base = baseIndex >= 0 ? args[baseIndex + 1] : undefined

  const head = routesFrom(readFileSync(ROUTE_TREE, "utf8"))
  const { screens } = capturesFrom(readFileSync(CAPTURE_LIST, "utf8"))
  const { exemptions } = capturesFrom(readFileSync(CAPTURE_FILE, "utf8"))

  if (all) {
    const missing = uncovered({ routes: head, screens, exemptions })
    console.log(
      `${missing.length} of ${head.length} routes have no capture entry:`
    )
    for (const route of missing) console.log(" ", route)
    return 0
  }

  if (!base) {
    console.error(
      "usage: capture-coverage.ts --base <git-ref> [--surfaces] | --all"
    )
    return 2
  }

  if (surfaces) {
    const covers = coversFrom(readFileSync(CAPTURE_LIST, "utf8"))
    const exempt = unphotographedFrom(readFileSync(CAPTURE_FILE, "utf8"))
    const added = changedSurfaces(base, "A")
    const modified = changedSurfaces(base, "M")
    const missing = uncoveredSurfaces({ added, modified, covers, exempt })
    if (missing.length === 0) {
      console.log(
        `capture coverage: ${added.length + modified.length} file(s) changed, every touched surface covered or exempt`
      )
      return 0
    }
    console.error(
      `capture coverage: ${missing.length} rendered surface(s) changed by this pull request have no screenshot and no reason:`
    )
    for (const file of missing) console.error(" ", file)
    console.error(
      "\nAdd a `covers:` entry naming this file to the screen that renders it in apps/web/e2e/captures/capture-list.ts, or a `glob` with a reason to UNPHOTOGRAPHED in ui.capture.ts."
    )
    return 1
  }

  const baseRoutes = new Set(routesFrom(gitShow(base, ROUTE_TREE)))
  const added = head.filter((route) => !baseRoutes.has(route))
  const missing = uncovered({ routes: added, screens, exemptions })

  if (missing.length === 0) {
    console.log(
      `capture coverage: ${added.length} added route(s), every one captured or exempt`
    )
    return 0
  }

  console.error(
    `capture coverage: ${missing.length} route(s) added by this change have no screenshot and no exemption:`
  )
  for (const route of missing) console.error(" ", route)
  console.error(
    "\nAdd an entry to SCREENS in apps/web/e2e/captures/capture-list.ts, or an entry to NOT_CAPTURED in ui.capture.ts with the reason there is no picture."
  )
  return 1
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
) {
  process.exit(main())
}
