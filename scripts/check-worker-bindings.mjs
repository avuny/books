#!/usr/bin/env node
// Fails when the DEPLOYED API Worker is missing a binding the code requires (#1566).
//
// Why this exists: `deploy.yml` migrates the database before it deploys the Worker, so a Worker that
// cannot start for want of a binding leaves production on the new schema with the old Worker still
// serving. `scripts/check-wrangler-vars.mjs` reads the committed `vars` block from the checkout and
// therefore says nothing about what the deployed Worker actually carries; this reads the deployed
// Worker's binding names from Cloudflare and compares them with one repo-side list,
// `apps/server/required-bindings.json`.
//
// Names only, never values. The Cloudflare settings response carries plain-text values for vars, so
// everything below maps `bindings[].name` and drops the rest before anything is printed or returned.
import { readFileSync } from "node:fs"

export const DEFAULT_WORKER = "hono-worker-api"
export const DEFAULT_LIST = "apps/server/required-bindings.json"
const API_BASE = "https://api.cloudflare.com/client/v4"

/** The binding names a Worker settings payload carries. Values are dropped here, on purpose. */
export function bindingNames(settings) {
  const bindings = Array.isArray(settings?.bindings) ? settings.bindings : []
  return bindings
    .map((binding) => (binding && typeof binding.name === "string" ? binding.name : null))
    .filter((name) => name !== null && name.length > 0)
}

/** Which required names the deployed Worker does not carry. Order follows the required list. */
export function compareBindings(required, present) {
  const have = new Set(present)
  return {
    missing: required.filter((name) => !have.has(name)),
    present: [...have].sort(),
  }
}

/** Reads the deployed Worker's binding names. Throws rather than passing when they cannot be read. */
export async function fetchBindingNames({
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
  return bindingNames(body?.result ?? {})
}

/** Turns the comparison into the lines a job prints, and says whether the check passed. */
export function evaluate({ required, present, worker = DEFAULT_WORKER }) {
  const { missing, present: names } = compareBindings(required, present)
  const lines = [`Worker ${worker} carries ${names.length} bindings: ${names.join(", ") || "(none)"}`]
  if (missing.length === 0) {
    lines.push(`bindings ok (${required.length} required, all present on ${worker})`)
    return { ok: true, missing, lines }
  }
  for (const name of missing) lines.push(`::error::Worker ${worker} is missing required binding ${name}`)
  lines.push(
    `::error::${missing.length} required binding(s) missing on ${worker}. Not deploying: the migrate step would otherwise run first and leave production on the new schema with the old Worker serving (#1566).`
  )
  return { ok: false, missing, lines }
}

function parseArgs(argv) {
  const args = { worker: DEFAULT_WORKER, list: DEFAULT_LIST, accountId: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_API_TOKEN }
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    const value = argv[i + 1]
    if (flag === "--worker" && value) { args.worker = value; i += 1 }
    else if (flag === "--list" && value) { args.list = value; i += 1 }
    else if (flag === "--account" && value) { args.accountId = value; i += 1 }
    else if (flag === "--token" && value) { args.token = value; i += 1 }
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

  const present = await fetchBindingNames({ accountId: args.accountId, token: args.token, worker: args.worker })
  const { ok, lines } = evaluate({ required, present, worker: args.worker })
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
