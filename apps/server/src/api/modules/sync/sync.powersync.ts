import { SYNC_POWERSYNC_STREAMS } from "@avuny/contracts/sync"
import { fail, ok, type Result } from "@avuny/utils"

/**
 * PowerSync Sync Streams + connector token (Phase 3).
 *
 * What is built here:
 * - The Sync Stream definitions: one SQL query per stream, with
 *   JWT parameters (`:org_id`, `:user_id`). These are the queries
 *   a PowerSync instance runs to decide what each phone receives.
 * - `GET /sync/powersync/token`: issues the short-lived HS256 JWT
 *   the phone presents to PowerSync as its connector auth, signed
 *   with `POWERSYNC_PRIVATE_KEY` (the key PowerSync was configured
 *   with). The token carries the org/user the streams filter on,
 *   so a phone can only ever sync its own tenant's rows.
 *
 * What is NOT built here (and must not be claimed):
 * - No live PowerSync Cloud deployment. The streams below must be
 *   created in the PowerSync Cloud dashboard (or a self-hosted
 *   PowerSync config file) with exactly this SQL, and the PowerSync
 *   instance must be pointed at this Postgres and given the same
 *   signing key. Until that is done this endpoint is the only live
 *   piece — and when `POWERSYNC_PRIVATE_KEY` is unset it fails
 *   with SYNC_POWERSYNC_NOT_CONFIGURED and the phone keeps using
 *   checkpoint pull (`GET /sync/pull`), which is the supported
 *   path. Live sync is an addition, never a requirement.
 * - No PowerSync data is written by this module: PowerSync reads
 *   Postgres directly (its own replication slot). The server's
 *   change_log / outbox protocol is unchanged and stays the
 *   source of truth for writes.
 *
 * Stream scoping (the security property): every stream filters on
 * `org_id = :org_id` FIRST. The JWT is minted server-side from
 * the authenticated user + the org in the URL path — the phone
 * cannot widen its own scope. A second tenant's rows are never in
 * a stream's result set, whatever the phone asks for.
 *
 * Tables synced live: reference data (items, parties), sales
 * orders, documents (invoices, payments, deliveries), and stock
 * movements / balances. Captures and the idempotency ledger are
 * NOT streamed: the phone writes those through POST
 * /sync/mutations only, and reads promotion state through
 * GET /sync/status + GET /sync/health.
 */

export interface PowerSyncStreamDefinition {
  name: string
  /** SQL PowerSync runs per sync, with :org_id / :user_id parameters from the JWT. */
  query: string
  parameters: string[]
  description: string
}

export const SYNC_POWERSYNC_STREAM_DEFINITIONS: PowerSyncStreamDefinition[] = [
  {
    name: "sync_reference",
    description:
      "Server-owned reference data the phone pulls read-only: active items and parties of the tenant.",
    parameters: ["org_id"],
    query: [
      "SELECT id, org_id, name, sku, is_active, updated_at FROM items WHERE org_id = :org_id AND is_active = true",
      "SELECT id, org_id, display_name, party_type, updated_at FROM parties WHERE org_id = :org_id",
    ].join(";\n"),
  },
  {
    name: "sync_sales_orders",
    description: "Sales orders of the tenant, all statuses (DRAFT included — the phone must show pending captures).",
    parameters: ["org_id"],
    query:
      "SELECT id, org_id, number, party_id, status, total_amount, updated_at FROM sales_orders WHERE org_id = :org_id",
  },
  {
    name: "sync_documents",
    description:
      "Posted documents the phone needs for allocation and display: invoices, payments, deliveries of the tenant.",
    parameters: ["org_id"],
    query: [
      "SELECT id, org_id, number, party_id, status, total_amount, updated_at FROM sales_invoices WHERE org_id = :org_id",
      "SELECT id, org_id, number, party_id, status, amount, updated_at FROM customer_payments WHERE org_id = :org_id",
      "SELECT id, org_id, number, sales_order_id, status, total_cost, updated_at FROM sales_deliveries WHERE org_id = :org_id",
    ].join(";\n"),
  },
  {
    name: "sync_stock",
    description:
      "Stock movements of the tenant (read-only on the phone; writes go through the outbox). There is no stock_balances table in this schema — balances are derived from movements — so the stream carries movements + lines and the phone derives on-hand from them, exactly as the checkpoint pull does.",
    parameters: ["org_id"],
    query: [
      "SELECT id, org_id, type, posted_at, source_type, source_id FROM stock_movements WHERE org_id = :org_id",
      "SELECT id, org_id, movement_id, item_id, from_location_id, to_location_id, quantity FROM stock_movement_lines WHERE org_id = :org_id",
    ].join(";\n"),
  },
]

export const SYNC_POWERSYNC_STREAM_NAMES: readonly string[] =
  SYNC_POWERSYNC_STREAMS

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")

/**
 * Minimal HS256 JWT (Web Crypto, no dependency — same approach as
 * the SigV4 signer). PowerSync verifies the signature with the
 * public key / shared secret configured on its side; `aud` is
 * `powersync` so the token cannot be replayed at another audience.
 */
export async function createPowerSyncToken(input: {
  secret: string
  userId: string
  orgId: string
  deviceId: string | null
  now?: Date
  ttlSeconds?: number
}): Promise<{ token: string; expiresAt: Date }> {
  const now = input.now ?? new Date()
  const ttl = input.ttlSeconds ?? 3600
  const expiresAt = new Date(now.getTime() + ttl * 1000)
  const header = { alg: "HS256", typ: "JWT" }
  const payload = {
    sub: input.userId,
    org_id: input.orgId,
    device_id: input.deviceId,
    aud: "powersync",
    iat: Math.floor(now.getTime() / 1000),
    exp: Math.floor(expiresAt.getTime() / 1000),
  }
  const encode = (value: unknown) =>
    base64Url(new TextEncoder().encode(JSON.stringify(value)))
  const signingInput = `${encode(header)}.${encode(payload)}`
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(input.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(signingInput)
    )
  )
  return { token: `${signingInput}.${base64Url(signature)}`, expiresAt }
}

export interface PowerSyncConfig {
  privateKey?: string
  endpoint?: string
}

export async function issuePowerSyncToken(
  config: PowerSyncConfig,
  input: { userId: string; orgId: string; deviceId: string | null }
): Promise<
  Result<
    { token: string; expiresAt: string; endpoint: string | null; streams: string[] },
    "SYNC_POWERSYNC_NOT_CONFIGURED"
  >
> {
  if (!config.privateKey) {
    return fail({
      error: "SYNC_POWERSYNC_NOT_CONFIGURED",
      msg: "Live PowerSync sync is not configured for this server",
    })
  }
  const { token, expiresAt } = await createPowerSyncToken({
    secret: config.privateKey,
    userId: input.userId,
    orgId: input.orgId,
    deviceId: input.deviceId,
  })
  return ok({
    data: {
      token,
      expiresAt: expiresAt.toISOString(),
      endpoint: config.endpoint ?? null,
      streams: [...SYNC_POWERSYNC_STREAMS],
    },
    msg: "PowerSync token issued",
  })
}

