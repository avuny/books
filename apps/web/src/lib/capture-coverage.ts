/**
 * The parsing half of the capture-coverage check (#965 follow-up). No file or process access here, so
 * it typechecks under the app's own tsconfig and the tests can exercise it; `scripts/capture-coverage.ts`
 * is the thin CLI around it that reads the two files and calls git.
 */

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

/**
 * `orgId` -> `orgId`; `adjustment.adjustmentId` -> `adjustmentId`. A capture path interpolates a
 * value, and the generated tree names the same segment `$adjustmentId`, so the last identifier in
 * the expression is the one that lines up with the route.
 */
const lastIdentifier = (expression: string): string => {
  const identifiers = expression.match(/[A-Za-z_$][A-Za-z0-9_$]*/g)
  if (!identifiers || identifiers.length === 0)
    throw new Error(
      `capture path interpolates a value that names nothing to match a route against: ${expression}`
    )
  return identifiers[identifiers.length - 1]!
}

/**
 * The capture list: one `path: (...) => \`...\`` per screen, plus the exemptions.
 *
 * The parameter list is deliberately not pinned (#1231). The list is written `path: ({ orgId }) =>`,
 * `path: ({ orgId, warehouseId }) =>` and `path: (ctx: { orgId: string; warehouseId: string }) =>`,
 * and a parser that matched only the first shape threw "read no screens from the capture list" on
 * every label-triggered capture run before a single picture was taken. Every interpolation is
 * normalised to the generated tree's `$name` form, not just `orgId`.
 */
export const capturesFrom = (source: string): { screens: string[]; exemptions: string[] } => {
  const screens = [...source.matchAll(/path:\s*\([^)]*\)\s*=>\s*`([^`]*)`/g)].map((m) =>
    normalizeRoute(
      m[1]!.replace(/\$\{([^}]*)\}/g, (_, expression: string) => "$" + lastIdentifier(expression))
    )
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
