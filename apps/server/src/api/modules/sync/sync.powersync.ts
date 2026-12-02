import { SYNC_POWERSYNC_STREAMS } from "@avuny/contracts/sync"
import { fail, ok, type Result } from "@avuny/utils"

/**
 * PowerSync Sync Streams + connector token (Phase 3).
 *
 * What is built here:
 * - The Sync Stream definitions: one SQL query per stream, written
 *   in Sync Streams (Edition 3) form. JWT claims are read with
 *   `auth.parameter('org_id')` — there are no `:named` SQL
 *   parameters in Edition 3, and the old `parameters` field on the
 *   definitions has been removed (it had no runtime meaning).
 *   `renderSyncConfigYaml()` renders the canonical
 *   `sync-config.yaml` from these definitions; the committed YAML
 *   file must equal that output (enforced by unit test) so the two
 *   can never drift.
 * - `GET /sync/powersync/token`: issues the short-lived RS256 JWT
 *   the phone presents to PowerSync as its connector auth, signed
 *   with the RSA private JWK in `POWERSYNC_PRIVATE_KEY_JWK`
 *   (the public JWK is published to PowerSync as JWKS, Cloud
 *   dashboard or self-hosted `service.yaml`). Header carries the
 *   `kid`; payload carries `aud: "avuny-powersync"` (one shared
 *   audience for Cloud and self-hosted), `iss: "avuny-books"`,
 *   `sub`/`org_id`/`device_id`, 15-minute TTL. HS256 survives
 *   only behind explicit dev flags (`POWERSYNC_SIGNING_MODE=hs256`
 *   + `ALLOW_DEV_POWERSYNC_AUTH=true`) and is refused otherwise.
 *   The token carries the org/user the streams filter on, so a
 *   phone can only ever sync its own tenant's rows.
 *
 * What is NOT built here (and must not be claimed):
 * - No live PowerSync Cloud deployment. The streams below must be
 *   created in the PowerSync Cloud dashboard (or a self-hosted
 *   PowerSync config file) with exactly this SQL, and the PowerSync
 *   instance must be pointed at this Postgres and given the same
 *   signing key. Until that is done this endpoint is the only live
 *   piece — and when no signing key is configured it fails
 *   with SYNC_POWERSYNC_NOT_CONFIGURED and the phone keeps using
 *   checkpoint pull (`GET /sync/pull`), which is the supported
 *   path. Live sync is an addition, never a requirement.
 * - The YAML has NOT been compile-checked against a live
 *   PowerSync instance or the real Sync Streams compiler — no
 *   such instance exists yet. That check is a Phase 5 production
 *   prerequisite, not something verified here.
 * - No PowerSync data is written by this module: PowerSync reads
 *   Postgres directly (its own replication slot). The server's
 *   change_log / outbox protocol is unchanged and stays the
 *   source of truth for writes.
 *
 * Stream scoping (the security property): every stream filters on
 * `org_id = auth.parameter('org_id')` FIRST. The JWT is minted
 * server-side from the authenticated user + the org in the URL
 * path — the phone cannot widen its own scope. A second tenant's
 * rows are never in a stream's result set, whatever the phone asks
 * for.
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
  /**
   * SQL PowerSync runs per sync, in Sync Streams (Edition 3) form.
   * The tenant claim is read with `auth.parameter('org_id')`;
   * never use `:org_id` (legacy Sync Rules syntax) or
   * `subscription.parameter(...)` (client-supplied, untrusted).
   */
  query: string
  description: string
}

export const SYNC_POWERSYNC_STREAM_DEFINITIONS: PowerSyncStreamDefinition[] = [
  {
    name: "sync_reference",
    description:
      "Server-owned reference data the phone pulls read-only: active items and parties of the tenant.",
    query: [
      "SELECT id, org_id, name, sku, is_active, updated_at FROM items WHERE org_id = auth.parameter('org_id') AND is_active = true",
      "SELECT id, org_id, display_name, party_type, updated_at FROM parties WHERE org_id = auth.parameter('org_id')",
    ].join(";\n"),
  },
  {
    name: "sync_sales_orders",
    description: "Sales orders of the tenant, all statuses (DRAFT included — the phone must show pending captures).",
    query:
      "SELECT id, org_id, number, party_id, status, total_amount, updated_at FROM sales_orders WHERE org_id = auth.parameter('org_id')",
  },
  {
    name: "sync_documents",
    description:
      "Posted documents the phone needs for allocation and display: invoices, payments, deliveries of the tenant.",
    query: [
      "SELECT id, org_id, number, party_id, status, total_amount, updated_at FROM sales_invoices WHERE org_id = auth.parameter('org_id')",
      "SELECT id, org_id, number, party_id, status, amount, updated_at FROM customer_payments WHERE org_id = auth.parameter('org_id')",
      "SELECT id, org_id, number, sales_order_id, status, total_cost, updated_at FROM sales_deliveries WHERE org_id = auth.parameter('org_id')",
    ].join(";\n"),
  },
  {
    name: "sync_stock",
    description:
      "Stock movements of the tenant (read-only on the phone; writes go through the outbox). There is no stock_balances table in this schema — balances are derived from movements — so the stream carries movements + lines and the phone derives on-hand from them, exactly as the checkpoint pull does.",
    query: [
      "SELECT id, org_id, type, posted_at, source_type, source_id FROM stock_movements WHERE org_id = auth.parameter('org_id')",
      "SELECT id, org_id, movement_id, item_id, from_location_id, to_location_id, quantity FROM stock_movement_lines WHERE org_id = auth.parameter('org_id')",
    ].join(";\n"),
  },
]

export const SYNC_POWERSYNC_STREAM_NAMES: readonly string[] =
  SYNC_POWERSYNC_STREAMS

/**
 * Renders the canonical `sync-config.yaml` (Edition 3) from the
 * stream definitions above. The committed file
 * `apps/server/src/api/modules/sync/sync-config.yaml` must equal
 * this output byte-for-byte — `sync.powersync.spec.ts` enforces
 * it, so the YAML and the TS definitions can never drift apart.
 * Deploy: paste into the PowerSync Cloud dashboard sync config,
 * or copy to the `sync-config.yaml` path referenced by the
 * self-hosted `service.yaml`. Do not hand-edit the YAML; change
 * the definitions here and re-render.
 *
 * Residual gap: this output has NOT been compile-checked against
 * a live PowerSync instance or the real Sync Streams compiler —
 * no such instance exists yet (Phase 5 prerequisite).
 */
export function renderSyncConfigYaml(): string {
  const lines: string[] = [
    "# PowerSync Sync Streams config (Edition 3) — canonical copy.",
    "# Generated from SYNC_POWERSYNC_STREAM_DEFINITIONS in",
    "# sync.powersync.ts via renderSyncConfigYaml(); do not hand-edit.",
    "# The unit test sync.powersync.spec.ts fails if this file drifts",
    "# from the rendered output.",
    "#",
    "# Deploy: paste into the PowerSync Cloud dashboard sync config,",
    "# or copy to the sync-config.yaml path referenced by the",
    "# self-hosted service.yaml. The same file serves both",
    "# deployments; only the place the public key / audience is",
    "# configured differs (see docs/ops/powersync-key-rotation.md).",
    "#",
    "# NOT compile-checked against a live PowerSync instance or the",
    "# real Sync Streams compiler — no such instance exists yet.",
    "# That check is a Phase 5 production prerequisite.",
    "config:",
    "  edition: 3",
    "streams:",
  ]
  for (const def of SYNC_POWERSYNC_STREAM_DEFINITIONS) {
    lines.push(`  ${def.name}:`, "    auto_subscribe: true", "    query: |")
    const statements = def.query.split(";\n")
    statements.forEach((statement, index) => {
      // Every statement but the last ends with ";" (the TS query
      // joins statements with ";\n" and has no trailing ";").
      lines.push(`      ${statement}${index < statements.length - 1 ? ";" : ""}`)
    })
  }
  return `${lines.join("\n")}\n`
}

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")

/** One shared audience for Cloud and self-hosted (PLAN §2): never the endpoint URL. */
export const POWERSYNC_DEFAULT_AUDIENCE = "avuny-powersync"
/** Issuer claim minted on every token (aids debugging; PowerSync does not require it). */
export const POWERSYNC_TOKEN_ISSUER = "avuny-books"
/**
 * Default token lifetime, seconds. 15 minutes balances revocation
 * latency (an issued token cannot be revoked except by key
 * rotation) against token-endpoint load. PowerSync requires expiry
 * ≤ 24h and recommends ≤ 60 min.
 */
export const POWERSYNC_DEFAULT_TOKEN_TTL_SECONDS = 900

export type PowerSyncSigningMode = "rs256" | "hs256"

/** Resolved signing configuration for one token mint. */
export interface PowerSyncTokenSigning {
  mode: PowerSyncSigningMode
  audience: string
  kid?: string
  /** RSA private JWK (RS256 only). */
  privateKeyJwk?: JsonWebKey
  /** Shared secret (HS256, dev only). */
  hs256Secret?: string
  /** HS256 is refused unless this is true (dev flag ALLOW_DEV_POWERSYNC_AUTH). */
  allowDevAuth?: boolean
}

/**
 * Signing configuration for `issuePowerSyncToken`, normally built
 * from the server config (`POWERSYNC_*` env vars). `privateKeyJwk`
 * accepts the parsed JWK or the raw JSON string from the env var.
 */
export interface PowerSyncConfig {
  /** Dev-only HS256 shared secret (POWERSYNC_PRIVATE_KEY). */
  privateKey?: string
  /** RS256 private JWK as parsed JSON or raw JSON string (POWERSYNC_PRIVATE_KEY_JWK). */
  privateKeyJwk?: JsonWebKey | string
  /** Key id, `powersync-<yyyy>-<nn>` (POWERSYNC_KID). Required for RS256. */
  kid?: string
  /** JWT audience (POWERSYNC_AUDIENCE). Defaults to `avuny-powersync`. */
  audience?: string
  /** Signing mode (POWERSYNC_SIGNING_MODE). Defaults to `rs256`. */
  signingMode?: PowerSyncSigningMode
  /** Token lifetime in seconds (POWERSYNC_TOKEN_TTL_SECONDS). Defaults to 900. */
  tokenTtlSeconds?: number
  /** Dev-only HS256 opt-in (ALLOW_DEV_POWERSYNC_AUTH). */
  allowDevAuth?: boolean
  /** PowerSync endpoint the phone connects to (POWERSYNC_ENDPOINT). */
  endpoint?: string
}

export type PowerSyncSigningResolution =
  | { ok: true; signing: PowerSyncTokenSigning }
  | { ok: false; reason: string }

/**
 * Validates the signing configuration and resolves it into the
 * form `createPowerSyncToken` needs. Anything unresolved means
 * "PowerSync is not (correctly) configured": the caller maps it
 * to SYNC_POWERSYNC_NOT_CONFIGURED (503) so the phone keeps using
 * checkpoint pull instead of failing hard. Production refusal of
 * HS256 is enforced earlier, at startup, by config validation
 * (`config.ts`); this function refuses it again here so a token
 * can never be minted HS256 without the explicit dev opt-in.
 */
export function resolvePowerSyncSigning(
  config: PowerSyncConfig
): PowerSyncSigningResolution {
  const mode = config.signingMode ?? "rs256"
  const audience = config.audience ?? POWERSYNC_DEFAULT_AUDIENCE

  if (mode === "hs256") {
    if (!config.allowDevAuth) {
      return {
        ok: false,
        reason:
          "HS256 PowerSync signing is dev-only: use POWERSYNC_SIGNING_MODE=rs256, or set ALLOW_DEV_POWERSYNC_AUTH=true for local development only",
      }
    }
    if (!config.privateKey) {
      return {
        ok: false,
        reason:
          "HS256 PowerSync signing is enabled but POWERSYNC_PRIVATE_KEY is not set",
      }
    }
    return {
      ok: true,
      signing: {
        mode,
        audience,
        kid: config.kid,
        hs256Secret: config.privateKey,
        allowDevAuth: true,
      },
    }
  }

  if (!config.privateKeyJwk) {
    return {
      ok: false,
      reason:
        "RS256 PowerSync signing is not configured: set POWERSYNC_PRIVATE_KEY_JWK and POWERSYNC_KID",
    }
  }
  let jwk: JsonWebKey
  try {
    jwk =
      typeof config.privateKeyJwk === "string"
        ? (JSON.parse(config.privateKeyJwk) as JsonWebKey)
        : config.privateKeyJwk
  } catch {
    return { ok: false, reason: "POWERSYNC_PRIVATE_KEY_JWK is not valid JSON" }
  }
  if (
    !jwk ||
    jwk.kty !== "RSA" ||
    typeof jwk.n !== "string" ||
    typeof jwk.e !== "string" ||
    typeof jwk.d !== "string"
  ) {
    return {
      ok: false,
      reason:
        "POWERSYNC_PRIVATE_KEY_JWK must be an RSA private JWK (kty RSA with n, e and d)",
    }
  }
  if (!config.kid) {
    return {
      ok: false,
      reason: "POWERSYNC_KID is required for RS256 PowerSync signing",
    }
  }
  return { ok: true, signing: { mode, audience, kid: config.kid, privateKeyJwk: jwk } }
}

/**
 * RS256 JWT (Web Crypto, no dependency — same approach as the
 * HS256/SigV4 signers). PowerSync verifies the signature against
 * the JWKS published on its side and matches `kid` to the
 * configured key; `aud` must match the audience configured on the
 * PowerSync instance (Cloud dashboard custom audience, or
 * `client_auth.audience` self-hosted). HS256 is kept ONLY for
 * local development behind `allowDevAuth`; production refuses it.
 */
export async function createPowerSyncToken(input: {
  userId: string
  orgId: string
  deviceId: string | null
  now?: Date
  ttlSeconds?: number
  signing: PowerSyncTokenSigning
}): Promise<{ token: string; expiresAt: Date }> {
  const now = input.now ?? new Date()
  const ttl = input.ttlSeconds ?? POWERSYNC_DEFAULT_TOKEN_TTL_SECONDS
  if (!Number.isFinite(ttl) || ttl <= 0) {
    throw new Error("PowerSync token TTL must be a positive number of seconds")
  }
  const expiresAt = new Date(now.getTime() + ttl * 1000)
  const signing = input.signing
  const header =
    signing.mode === "rs256"
      ? { alg: "RS256", typ: "JWT", kid: signing.kid }
      : {
          alg: "HS256",
          typ: "JWT",
          ...(signing.kid ? { kid: signing.kid } : {}),
        }
  const payload = {
    sub: input.userId,
    org_id: input.orgId,
    device_id: input.deviceId,
    aud: signing.audience,
    iss: POWERSYNC_TOKEN_ISSUER,
    iat: Math.floor(now.getTime() / 1000),
    exp: Math.floor(expiresAt.getTime() / 1000),
  }
  const encode = (value: unknown) =>
    base64Url(new TextEncoder().encode(JSON.stringify(value)))
  const signingInput = `${encode(header)}.${encode(payload)}`
  let signature: Uint8Array
  if (signing.mode === "rs256") {
    if (!signing.kid || !signing.privateKeyJwk) {
      throw new Error("RS256 PowerSync signing requires a kid and a private JWK")
    }
    const key = await crypto.subtle.importKey(
      "jwk",
      signing.privateKeyJwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    )
    signature = new Uint8Array(
      await crypto.subtle.sign(
        "RSASSA-PKCS1-v1_5",
        key,
        new TextEncoder().encode(signingInput)
      )
    )
  } else {
    if (!signing.allowDevAuth) {
      throw new Error(
        "HS256 PowerSync signing is dev-only: production must use RS256 (POWERSYNC_SIGNING_MODE=rs256)"
      )
    }
    if (!signing.hs256Secret) {
      throw new Error("HS256 PowerSync signing requires POWERSYNC_PRIVATE_KEY")
    }
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(signing.hs256Secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    )
    signature = new Uint8Array(
      await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(signingInput)
      )
    )
  }
  return { token: `${signingInput}.${base64Url(signature)}`, expiresAt }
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
  const resolved = resolvePowerSyncSigning(config)
  if (!resolved.ok) {
    return fail({
      error: "SYNC_POWERSYNC_NOT_CONFIGURED",
      msg: resolved.reason,
    })
  }
  const { token, expiresAt } = await createPowerSyncToken({
    userId: input.userId,
    orgId: input.orgId,
    deviceId: input.deviceId,
    ttlSeconds: config.tokenTtlSeconds ?? POWERSYNC_DEFAULT_TOKEN_TTL_SECONDS,
    signing: resolved.signing,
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

