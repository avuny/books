/**
 * Every route a pull request adds needs a screenshot in the UI capture artifact, or a written
 * reason why not.
 *
 * Why this exists: `apps/web/e2e/captures/ui.capture.ts` is a hand-maintained list of screens, and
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
 * Usage:
 *   node --experimental-strip-types scripts/capture-coverage.ts --base origin/dev
 *   node --experimental-strip-types scripts/capture-coverage.ts --all
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
export const ROUTE_TREE = resolve(HERE, "../src/routeTree.gen.ts")
export const CAPTURE_LIST = resolve(HERE, "../e2e/captures/ui.capture.ts")

/** `'/organization/$orgId/settings/modules/'` -> `'/organization/$orgId/settings/modules'`. */
export const normalizeRoute = (path: string): string => {
  const trimmed = path.replace(/\/+$/, "")
  return (trimmed === "" ? "/" : trimmed).replace(/:([A-Za-z]+)/g, "$$$1")
}

/**
 * The route paths out of the generated tree. Only the `fullPaths` union is read: the file is 2,800
 * lines of imports and route objects, and the union is the one place the paths are written plainly.
 */
export const routesFrom = (source: string): string[] => {
  const block = /fullPaths:\s*\n((?:\s*\| '[^']*'\n)+)/.exec(source)
  if (!block) throw new Error("no `fullPaths:` union in the route tree: the generator changed, fix this check")
  const paths = [...block[1].matchAll(/\| '([^']*)'/g)].map((m) => normalizeRoute(m[1]!))
  const unique = [...new Set(paths)]
  if (unique.length < 20)
    throw new Error(`read only ${unique.length} routes from the route tree, which cannot be right`)
  return unique.sort()
}

/** The capture list: one `path: (orgId: string) => \`...\`` per screen, plus the exemptions. */
export const capturesFrom = (source: string): { screens: string[]; exemptions: string[] } => {
  const screens = [...source.matchAll(/path: \(orgId: string\) => `([^`]*)`/g)].map((m) =>
    normalizeRoute(m[1]!.replace(/\$\{orgId\}/g, "$orgId"))
  )
  const exemptions = [...source.matchAll(/prefix: "([^"]+)"/g)].map((m) => normalizeRoute(m[1]!))
  if (screens.length === 0)
    throw new Error("read no screens from the capture list: its shape changed, fix this check")
  return { screens, exemptions }
}

/** Routes with no capture entry and no exemption. Prefix match on exemptions, exact on captures. */
export const uncovered = (input: {
  routes: string[]
  screens: string[]
  exemptions: string[]
}): string[] =>
  input.routes.filter(
    (route) =>
      !input.screens.includes(route) &&
      !input.exemptions.some((prefix) => route === prefix || route.startsWith(prefix + "/"))
  )

const gitShow = (ref: string, path: string): string => {
  const relative = path.slice(resolve(HERE, "../../..").length + 1)
  return execFileSync("git", ["show", `${ref}:${relative}`], { encoding: "utf8" })
}

const main = () => {
  const args = process.argv.slice(2)
  const all = args.includes("--all")
  const baseIndex = args.indexOf("--base")
  const base = baseIndex >= 0 ? args[baseIndex + 1] : undefined

  const head = routesFrom(readFileSync(ROUTE_TREE, "utf8"))
  const { screens, exemptions } = capturesFrom(readFileSync(CAPTURE_LIST, "utf8"))

  if (all) {
    const missing = uncovered({ routes: head, screens, exemptions })
    console.log(`${missing.length} of ${head.length} routes have no capture entry:`)
    for (const route of missing) console.log(" ", route)
    return 0
  }

  if (!base) {
    console.error("usage: capture-coverage.ts --base <git-ref> | --all")
    return 2
  }

  const baseRoutes = new Set(routesFrom(gitShow(base, ROUTE_TREE)))
  const added = head.filter((route) => !baseRoutes.has(route))
  const missing = uncovered({ routes: added, screens, exemptions })

  if (missing.length === 0) {
    console.log(`capture coverage: ${added.length} added route(s), every one captured or exempt`)
    return 0
  }

  console.error(
    `capture coverage: ${missing.length} route(s) added by this change have no screenshot and no exemption:`
  )
  for (const route of missing) console.error(" ", route)
  console.error(
    "\nAdd an entry to SCREENS in apps/web/e2e/captures/ui.capture.ts, or an entry to NOT_CAPTURED there with the reason there is no picture."
  )
  return 1
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exit(main())
}
