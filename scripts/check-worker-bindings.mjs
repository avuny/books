#!/usr/bin/env node
// Fails when the DEPLOYED API Worker is missing a binding the code requires (#1566).
//
// Why this exists: `deploy.yml` migrates the database before it deploys the Worker, so a Worker that
// cannot start for want of a binding leaves production on the new schema with the old Worker still
// serving. `scripts/check-wrangler-vars.mjs` reads the committed `vars` block from the checkout and
// therefore says nothing about what the deployed Worker actually carries; this reads the deployed
// Worker's bindings from Cloudflare and compares them with one repo-side list,
// `apps/server/required-bindings.json`.
//
// Names and TYPES only, never values. The Cloudflare settings response carries plain-text values for
// vars, so everything below maps `name` and `type` and drops the rest before anything is printed or
// returned.
//
// Type-awareness is the point of the plain-var rule (#1566 §3): `wrangler deploy` replaces
// dashboard-set plain variables with the committed `vars` block, so a required name that exists on the
// Worker only as a dashboard `plain_text` var is wiped by the very deploy this check guards. Such a
// name counts as MISSING unless it is in the committed `vars` block. A `secret_text` binding persists
// across deploys and counts as present.
import { readFileSync } from "node:fs"

export const DEFAULT_WORKER = "hono-worker-api"
export const DEFAULT_LIST = "apps/server/required-bindings.json"
export const DEFAULT_VARS_FILE = "apps/server/wrangler.jsonc"
const API_BASE = "https://api.cloudflare.com/client/v4"

const PLAIN_TYPES = new Set(["plain_text", "text", "json"])

/** The `name`/`type` pairs a Worker settings payload carries. Values are dropped here, on purpose. */
export function bindingTypes(settings) {
  const bindings = Array.isArray(settings?.bindings) ? settings.bindings : []
  return bindings
    .filter((binding) => binding && typeof binding.name === "string" && binding.name.length > 0)
    .map((binding) => ({ name: binding.name, type: typeof binding.type === "string" ? binding.type : "unknown" }))
}

/** Binding names only. Kept for callers that do not care about the type. */
export function bindingNames(settings) {
  return bindingTypes(settings).map((binding) => binding.name)
}

/** Keys of the committed `vars` block: what `wrangler deploy` will actually set. */
export function committedVars(path = DEFAULT_VARS_FILE) {
  const text = readFileSync(path, "utf8").replace(/(^|\s)\/\/.*$/gm, "$1")
  const vars = JSON.parse(text).vars ?? {}
  return Object.keys(vars)
}

/**
 * Which required names survive the deploy that follows this check.
 *
 * - `secret_text` (and any other non-plain binding type that carries a value) persists: present.
 * - a plain var is present only when its name is in the committed `vars` block, because the deploy
 *   replaces dashboard plain variables with that block.
 * - a name that is not on the Worker at all, or is bound as something that is not an environment
 *   variable, is missing.
 */
export function compareBindings({ required, bindings, committedVars: committed = [] }) {
  const byName = new Map(bindings.map((binding) => [binding.name, binding.type]))
  const committedSet = new Set(committed)
  const missing = []
  const present = []
  for (const name of required) {
    const type = byName.get(name)
    if (type === undefined) {
      missing.push({ name, reason: "not on the Worker" })
    } else if (PLAIN_TYPES.has(type)) {
      if (committedSet.has(name)) present.push({ name, type, source: "committed vars block" })
      else
        missing.push({
          name,
          reason: `dashboard-only ${type}: wrangler deploy replaces dashboard plain variables with the committed vars block, so this is wiped at deploy`,
        })
    } else if (type === "secret_text") {
      present.push({ name, type, source: "secret" })
    } else {
      missing.push({ name, reason: `bound as ${type}, which is not an environment variable` })
    }
  }
  return { missing, present }
}

/** Turns the comparison into the lines a job prints, and says whether the check passed. */
export function evaluate({ required, bindings, committedVars: committed = [], worker = DEFAULT_WORKER }) {
  const { missing, present } = compareBindings({ required, bindings, committedVars: committed })
  const lines = [`Worker ${worker} carries ${bindings.length} bindings (names and types only, never values)`]
  for (const item of present) lines.push(`  ok      ${item.name} (${item.type}, ${item.source})`)
  for (const item of missing) lines.push(`  MISSING ${item.name} (${item.reason})`)
  if (missing.length === 0) {
    lines.push(`bindings ok (${required.length} required, all present on ${worker} after the deploy)`)
    return { ok: true, missing, lines }
  }
  for (const item of missing) lines.push(`::error::Worker ${worker} is missing required binding ${item.name} (${item.reason})`)
  lines.push(
    `::error::${missing.length} required binding(s) missing on ${worker}. Not deploying: the migrate step would otherwise run first and leave production on the new schema with the old Worker serving (#1566).`
  )
  return { ok: false, missing, lines }
}

/** Reads the deployed Worker's bindings. Throws rather than passing when they cannot be read. */
export async function fetchBindings({
  accountId,
  token,
  worker = DEFAULT_WORKER,
  fetchImpl = fetch,
  apiBase = API_BASE,
}) {
  const url = `${apiBase}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(worker)}/settings`
  const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } })
  const text = await res.text()
  if (!res.ok) {
    throw new Error(
      `cannot read the bindings of Worker ${worker} (HTTP ${res.status}). A Worker that does not exist, or a token that cannot read it, is a failure here and not a pass.`
    )
  }
  let body
  try {
    body = JSON.parse(text)
  } catch {
    throw new Error(`Cloudflare returned a body that is not JSON for Worker ${worker}`)
  }
  if (body?.success === false) {
    const detail = Array.isArray(body.errors) && body.errors.length ? `: ${body.errors.map((e) => e?.message ?? "unknown").join("; ")}` : ""
    throw new Error(`Cloudflare refused the settings request for Worker ${worker}${detail}`)
  }
  return bindingTypes(body?.result ?? {})
}

function parseArgs(argv) {
  // No --token: the token comes from the environment only, so it never appears in a process list.
  const args = {
    worker: DEFAULT_WORKER,
    list: DEFAULT_LIST,
    varsFile: DEFAULT_VARS_FILE,
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    token: process.env.CLOUDFLARE_API_TOKEN,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    const value = argv[i + 1]
    if (flag === "--worker" && value) { args.worker = value; i += 1 }
    else if (flag === "--list" && value) { args.list = value; i += 1 }
    else if (flag === "--vars-file" && value) { args.varsFile = value; i += 1 }
    else if (flag === "--account" && value) { args.accountId = value; i += 1 }
    else throw new Error(`unknown argument: ${flag}`)
  }
  return args
}

async function main(argv) {
  const args = parseArgs(argv)
  const parsed = JSON.parse(readFileSync(args.list, "utf8"))
  const required = Array.isArray(parsed?.required) ? parsed.required : []
  if (required.length === 0) throw new Error(`${args.list} lists no required bindings; that would make this check pass by being empty`)
  if (!args.accountId) throw new Error("CLOUDFLARE_ACCOUNT_ID is not set")
  if (!args.token) throw new Error("CLOUDFLARE_API_TOKEN is not set")

  const committed = committedVars(args.varsFile)
  const bindings = await fetchBindings({ accountId: args.accountId, token: args.token, worker: args.worker })
  const { ok, lines } = evaluate({ required, bindings, committedVars: committed, worker: args.worker })
  for (const line of lines) (line.startsWith("::error::") ? console.error : console.log)(line)
  return ok ? 0 : 1
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`::error::${error.message}`)
      process.exit(1)
    })
}
