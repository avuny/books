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
  if (!block)
    throw new Error(
      "no `fullPaths:` union in the route tree: the generator changed, fix this check"
    )
  const paths = [...block[1].matchAll(/\| '([^']*)'/g)].map((m) =>
    normalizeRoute(m[1]!)
  )
  const unique = [...new Set(paths)]
  if (unique.length < 20)
    throw new Error(
      `read only ${unique.length} routes from the route tree, which cannot be right`
    )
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
export const capturesFrom = (
  source: string
): { screens: string[]; exemptions: string[] } => {
  const screens = [
    ...source.matchAll(/path:\s*\([^)]*\)\s*=>\s*`([^`]*)`/g),
  ].map((m) =>
    normalizeRoute(
      m[1]!.replace(
        /\$\{([^}]*)\}/g,
        (_, expression: string) => "$" + lastIdentifier(expression)
      )
    )
  )
  const exemptions = [...source.matchAll(/prefix: "([^"]+)"/g)].map((m) =>
    normalizeRoute(m[1]!)
  )
  if (screens.length === 0)
    throw new Error(
      "read no screens from the capture list: its shape changed, fix this check"
    )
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
      !input.exemptions.some(
        (prefix) => route === prefix || route.startsWith(prefix + "/")
      )
  )

/** A file this app renders: a `.tsx` surface under `features/` or `routes/`, never a test. */
export const isSurface = (file: string): boolean =>
  /^(features|routes)\/.*\.tsx$/.test(file) && !/\.(test|spec)\.tsx$/.test(file)

/** `features/pos-sale-module/**` -> `features/pos-sale-module`; `features/a/b.tsx` -> `features/a`. */
export const mappedDirectory = (glob: string): string => {
  const slash = glob.lastIndexOf("/")
  return slash === -1 ? "" : glob.slice(0, slash)
}

const globToRegExp = (glob: string): RegExp => {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  const pattern = escaped.replace(/\*\*|\*/g, (match) =>
    match === "**" ? ".*" : "[^/]*"
  )
  return new RegExp(`^${pattern}$`)
}

/** Whether a `covers:` glob matches a file, relative to `apps/web/src`. */
export const coveredBy = (file: string, globs: string[]): boolean =>
  globs.some((glob) => globToRegExp(glob).test(file))

/**
 * The `covers:` globs the capture entries declare, relative to `apps/web/src` (#1385).
 *
 * Read from the declaration rather than from a second list, for the reason #1291 settled on the
 * route side: two lists drift, and the one the job does not read is the one that stays wrong.
 */
export const coversFrom = (source: string): string[] =>
  [...source.matchAll(/covers:\s*\[([\s\S]*?)\]/g)].flatMap((block) =>
    [...block[1]!.matchAll(/"([^"]+)"/g)].map((quoted) => quoted[1]!)
  )

/** `UNPHOTOGRAPHED` globs, the surface-side twin of `NOT_CAPTURED`. */
export const unphotographedFrom = (source: string): string[] =>
  [...source.matchAll(/glob:\s*"([^"]+)"/g)].map((match) => match[1]!)

/**
 * The rendered surfaces a change touches that no capture entry covers (#1385).
 *
 * Judged only where the answer can be kept honest: a file this change **adds**, or a file in a
 * feature directory that **already declares** a `covers` glob. Everything else is backlog, and
 * failing on the backlog would fail every run - the same reason `uncovered` judges added routes
 * only. A mapped module therefore cannot gain an unphotographed screen, while an unmapped module
 * costs nothing until someone maps it.
 */
export const uncoveredSurfaces = (input: {
  added: string[]
  modified: string[]
  covers: string[]
  exempt: string[]
}): string[] => {
  const mapped = new Set(
    input.covers.map(mappedDirectory).filter((directory) => directory !== "")
  )
  const judged = [
    ...input.added.filter(isSurface),
    ...input.modified.filter(
      (file) => isSurface(file) && mapped.has(mappedDirectory(file))
    ),
  ]
  return [...new Set(judged)]
    .filter(
      (file) => !coveredBy(file, input.covers) && !coveredBy(file, input.exempt)
    )
    .sort()
}
