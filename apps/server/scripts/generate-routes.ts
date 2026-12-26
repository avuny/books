// generate-routes.ts
// Auto-generates the module import block and app.route() registrations in
// src/api/routes.ts by scanning src/api/modules/* for exported *Routes identifiers.
// Every router instance a module exports is registered (#1921): a module with
// two, like inventory-costing, mounts both.
//
// Route path override: add module → path entries to scripts/routes.config.json.
// An entry may instead be { "path": ..., "comment": [...] } when the override
// needs its reason kept beside the mount; the comment lines are emitted above
// the mount so regeneration cannot eat the explanation (#1921).
//
// Usage:
//   tsx ./scripts/generate-routes.ts
//   tsx ./scripts/generate-routes.ts --watch

import {
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  watch,
} from "node:fs"
import { resolve, dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const modulesDir = resolve(__dirname, "../src/api/modules")
const routesFilePath = resolve(__dirname, "../src/api/routes.ts")
const configPath = resolve(__dirname, "routes.config.json")

// ---------------------------------------------------------------------------
// Region markers written into routes.ts so the script can surgically update
// only the auto-generated sections, leaving the rest of the file untouched.
// ---------------------------------------------------------------------------
const IMPORTS_START = "// [codegen:imports:start]"
const IMPORTS_END = "// [codegen:imports:end]"
const ROUTES_START = "// [codegen:routes:start]"
const ROUTES_END = "// [codegen:routes:end]"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toCamelCase(str: string): string {
  return str
    .split(/[-_]/)
    .map((word, i) =>
      i === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join("")
}

interface RouteOverride {
  path: string
  comment?: string[]
}

/** Reads routes.config.json (if it exists) and returns the path overrides. */
function loadConfig(): Record<string, RouteOverride> {
  try {
    const raw = JSON.parse(readFileSync(configPath, "utf-8")) as Record<
      string,
      string | RouteOverride
    >
    return Object.fromEntries(
      Object.entries(raw).map(([moduleName, override]) => [
        moduleName,
        typeof override === "string" ? { path: override } : override,
      ])
    )
  } catch {
    return {}
  }
}

/**
 * Returns every exported identifier in a module index.ts that ends with
 * "Routes" and is a router instance (e.g. `organizationRoutes`,
 * `inventoryCostingReportRoutes`), in declaration order.
 *
 * Factory functions (e.g. `createUnitRoutes`) also end with "Routes" but
 * return a router only when called — passing one directly to app.route()
 * causes a runtime crash — so they are registered only when a module exports
 * no instance at all, which preserves the previous fallback.
 */
export function routesExportsFromIndexSource(content: string): string[] {
  // Match patterns like:
  //   export { fooRoutes } from "..."
  //   export { fooRoutes, Bar } from "..."
  const exportedNames = [
    ...content.matchAll(/export\s*\{([^}]+)\}/g),
  ].flatMap((m) =>
    m[1]
      .split(",")
      .map((s) => s.trim().split(/\s+/)[0]) // handle "name as alias"
      .filter(Boolean)
  )

  const allRoutes = [...new Set(exportedNames)].filter((n) =>
    n.endsWith("Routes")
  )
  const instances = allRoutes.filter((n) => !n.startsWith("create"))
  return instances.length > 0 ? instances : allRoutes.slice(0, 1)
}

/** Scans a module's index.ts for its exported router instances. */
function findRoutesExports(moduleDir: string): string[] {
  try {
    return routesExportsFromIndexSource(
      readFileSync(join(moduleDir, "index.ts"), "utf-8")
    )
  } catch {
    return []
  }
}

// ---------------------------------------------------------------------------
// Core generator
// ---------------------------------------------------------------------------

export function generateRoutes(): void {
  const config = loadConfig()

  // Collect every router instance each module exports (#1921): one entry per
  // export, modules in folder order, exports in index.ts declaration order.
  const entries = readdirSync(modulesDir)
    .filter((name) => {
      const fullPath = join(modulesDir, name)
      return statSync(fullPath).isDirectory() && !name.startsWith(".")
    })
    .sort()
    .flatMap((moduleName) => {
      const moduleDir = join(modulesDir, moduleName)
      const routesExports = findRoutesExports(moduleDir)
      if (routesExports.length === 0) return []

      // Determine the URL path: prefer config override, fall back to
      // "/" + camelCase of the folder name.
      const override = config[moduleName]
      const routePath = override?.path ?? `/${toCamelCase(moduleName)}`

      return routesExports.map((routesExport, index) => ({
        moduleName,
        routesExport,
        routePath,
        comment: index === 0 ? override?.comment : undefined,
      }))
    })

  if (entries.length === 0) {
    console.warn("[routes] No *Routes exports found — aborting.")
    return
  }

  // Build the new codegen blocks
  const importsBlock = entries
    .map(
      ({ moduleName, routesExport }) =>
        `import { ${routesExport} } from "./modules/${moduleName}/index.js"`
    )
    .join("\n")

  const routesBlock = entries
    .map(({ routePath, routesExport, comment }) =>
      [
        ...(comment ?? []).map((line) => `// ${line}`),
        `app.route("${routePath}", ${routesExport})`,
      ].join("\n")
    )
    .join("\n")

  // Read the current routes.ts and replace between the markers
  let source = readFileSync(routesFilePath, "utf-8")

  const replaceRegion = (
    src: string,
    startMarker: string,
    endMarker: string,
    newContent: string
  ): string => {
    const startIdx = src.indexOf(startMarker)
    const endIdx = src.indexOf(endMarker)

    if (startIdx === -1 || endIdx === -1) {
      throw new Error(
        `[routes] Marker not found in routes.ts.\n  Missing: "${startMarker}" or "${endMarker}"\n  Add both marker comments to routes.ts first.`
      )
    }

    const before = src.slice(0, startIdx + startMarker.length)
    const after = src.slice(endIdx)
    return `${before}\n${newContent}\n${after}`
  }

  source = replaceRegion(source, IMPORTS_START, IMPORTS_END, importsBlock)
  source = replaceRegion(source, ROUTES_START, ROUTES_END, routesBlock)

  writeFileSync(routesFilePath, source, "utf-8")

  console.log(`[routes] Successfully updated: ${routesFilePath}`)
  console.log(
    `[routes] Registered ${entries.length} module route(s):`,
    entries.map((e) => `${e.moduleName} -> ${e.routePath}`).join(", ")
  )
}

// Run only when invoked as a script, so unit tests can import the pure
// export-collection rule without regenerating routes.ts.
const invokedAsScript =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (invokedAsScript) {
  generateRoutes()

  if (process.argv.includes("--watch")) {
    console.log("[routes] Watching for changes in modules directory...")
    let timeout: NodeJS.Timeout | null = null
    watch(modulesDir, { recursive: false }, () => {
      if (timeout) clearTimeout(timeout)
      timeout = setTimeout(() => {
        console.log("[routes] Change detected, regenerating...")
        generateRoutes()
      }, 300)
    })
  }
}
