import { and, eq } from "drizzle-orm"
import { paymentProviders, type DB, type Tx } from "@avuny/db"
import type { BillingProvider } from "./provider-port.js"

export type BillingMode = "test" | "live"

/**
 * What an adapter factory receives: the gateway row's non-secret `config` and the secrets read from
 * the Worker. `secretRef` on the row names an environment variable that holds ONE JSON object of
 * secrets, for example `{"apiKey":"...","hmacSecret":"..."}`. Secrets never live in the database.
 */
export interface GatewayContext {
  code: string
  environment: BillingMode
  config: Record<string, unknown>
  secrets: Record<string, string>
}

export type GatewayFactory = (ctx: GatewayContext) => BillingProvider

/** Code to factory. Adding a gateway is one factory here plus a row in the admin app. */
export type GatewayFactories = Record<string, GatewayFactory>

export type EnvLike = Record<string, string | undefined>

export type ResolveGatewayResult =
  | { ok: true; provider: BillingProvider }
  | {
      ok: false
      code:
        | "GATEWAY_NOT_FOUND"
        | "GATEWAY_DISABLED"
        | "GATEWAY_NO_ADAPTER"
        | "GATEWAY_SECRETS_MISSING"
    }

export const parseSecrets = (
  raw: string | undefined
): Record<string, string> | null => {
  if (!raw) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== "object" || Array.isArray(v)) return null
    const out: Record<string, string> = {}
    for (const [k, val] of Object.entries(v)) {
      if (typeof val !== "string") return null
      out[k] = val
    }
    return out
  } catch {
    return null
  }
}

/**
 * Build the adapter for a gateway row. Webhooks resolve even when the row is later disabled?
 * No: a disabled gateway is refused, so switching it off in the admin app stops it at once.
 */
export async function resolveGateway(
  db: DB | Tx,
  env: EnvLike,
  factories: GatewayFactories,
  code: string,
  mode: BillingMode
): Promise<ResolveGatewayResult> {
  const [row] = await db
    .select()
    .from(paymentProviders)
    .where(
      and(
        eq(paymentProviders.code, code),
        eq(paymentProviders.environment, mode)
      )
    )
  if (!row) return { ok: false, code: "GATEWAY_NOT_FOUND" }
  if (!row.isEnabled) return { ok: false, code: "GATEWAY_DISABLED" }
  const factory = factories[code]
  if (!factory) return { ok: false, code: "GATEWAY_NO_ADAPTER" }
  const secrets = row.secretRef ? parseSecrets(env[row.secretRef]) : {}
  if (!secrets) return { ok: false, code: "GATEWAY_SECRETS_MISSING" }
  return {
    ok: true,
    provider: factory({
      code,
      environment: mode,
      config: row.config,
      secrets,
    }),
  }
}
