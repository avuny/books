import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import { PowerSyncTokenResponseSchema } from "@avuny/contracts/sync"
import { loadConfig } from "../../../config.js"
import {
  createPowerSyncToken,
  issuePowerSyncToken,
  POWERSYNC_DEFAULT_AUDIENCE,
  POWERSYNC_DEFAULT_TOKEN_TTL_SECONDS,
  renderSyncConfigYaml,
  resolvePowerSyncSigning,
  SYNC_POWERSYNC_STREAM_DEFINITIONS,
  type PowerSyncConfig,
} from "../sync.powersync.js"

const here = dirname(fileURLToPath(import.meta.url))
const yamlPath = resolve(here, "../sync-config.yaml")

const NOW = new Date("2026-12-01T10:00:00Z")
const USER_ID = "0196a000-0000-7000-8000-000000000001"
const ORG_ID = "0196a000-0000-7000-8000-000000000002"
const DEVICE_ID = "0196a000-0000-7000-8000-000000000003"
const KID = "powersync-2026-01"

/** Test-only RSA key pair (generated per run, never committed or stored). */
let privateJwk: JsonWebKey
let publicJwk: JsonWebKey

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  )
  privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey)
  publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey)
})

const rs256Signing = () => ({
  mode: "rs256" as const,
  audience: POWERSYNC_DEFAULT_AUDIENCE,
  kid: KID,
  privateKeyJwk: privateJwk,
})

/** Minimal local verifier: what PowerSync does with the JWKS. */
async function verifyRs256(
  token: string,
  key: JsonWebKey,
  expectedAudience: string,
  now: Date = NOW
): Promise<{ header: Record<string, unknown>; payload: Record<string, unknown> }> {
  const [headerPart, payloadPart, signaturePart] = token.split(".")
  if (!headerPart || !payloadPart || !signaturePart) {
    throw new Error("malformed token")
  }
  const header = JSON.parse(Buffer.from(headerPart, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >
  const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >
  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    key,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  )
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    Buffer.from(signaturePart, "base64url"),
    new TextEncoder().encode(`${headerPart}.${payloadPart}`)
  )
  if (!valid) throw new Error("bad RS256 signature")
  if (payload.aud !== expectedAudience) {
    throw new Error(`wrong audience: ${String(payload.aud)}`)
  }
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= now.getTime()) {
    throw new Error("token expired")
  }
  return { header, payload }
}

describe("PowerSync streams (Edition 3)", () => {
  it("defines exactly the four streams the token response advertises", () => {
    expect(SYNC_POWERSYNC_STREAM_DEFINITIONS.map((d) => d.name)).toEqual([
      "sync_reference",
      "sync_sales_orders",
      "sync_documents",
      "sync_stock",
    ])
  })

  it("filters every stream on org_id = auth.parameter('org_id') first, with no legacy :org_id", () => {
    for (const def of SYNC_POWERSYNC_STREAM_DEFINITIONS) {
      expect(def.query).not.toContain(":org_id")
      expect(def.query).not.toContain(":user_id")
      expect(def.query).not.toContain("subscription.parameter(")
      for (const statement of def.query.split(";\n")) {
        expect(statement).toContain("auth.parameter('org_id')")
      }
    }
  })

  it("renders sync-config.yaml byte-for-byte from the TS definitions (no drift)", () => {
    const committed = readFileSync(yamlPath, "utf8")
    expect(committed).toBe(renderSyncConfigYaml())
  })

  it("renders edition 3 with auto_subscribe on every stream", () => {
    const yaml = renderSyncConfigYaml()
    expect(yaml).toContain("edition: 3")
    for (const def of SYNC_POWERSYNC_STREAM_DEFINITIONS) {
      expect(yaml).toContain(`  ${def.name}:\n    auto_subscribe: true`)
    }
    expect(yaml.match(/auto_subscribe: true/g)?.length).toBe(
      SYNC_POWERSYNC_STREAM_DEFINITIONS.length
    )
  })
})

describe("createPowerSyncToken (RS256)", () => {
  it("signs RS256: signature verifies with the public JWK, kid/aud/iss correct, exp-iat = 900", async () => {
    const { token, expiresAt } = await createPowerSyncToken({
      userId: USER_ID,
      orgId: ORG_ID,
      deviceId: DEVICE_ID,
      now: NOW,
      signing: rs256Signing(),
    })
    const { header, payload } = await verifyRs256(
      token,
      publicJwk,
      POWERSYNC_DEFAULT_AUDIENCE
    )
    expect(header).toMatchObject({ alg: "RS256", typ: "JWT", kid: KID })
    expect(payload).toMatchObject({
      sub: USER_ID,
      org_id: ORG_ID,
      device_id: DEVICE_ID,
      aud: POWERSYNC_DEFAULT_AUDIENCE,
      iss: "avuny-books",
    })
    expect(payload.exp as number).toBe(
      (payload.iat as number) + POWERSYNC_DEFAULT_TOKEN_TTL_SECONDS
    )
    expect(expiresAt.toISOString()).toBe(
      new Date((payload.exp as number) * 1000).toISOString()
    )
  })

  it("honours a configured TTL", async () => {
    const { token } = await createPowerSyncToken({
      userId: USER_ID,
      orgId: ORG_ID,
      deviceId: null,
      now: NOW,
      ttlSeconds: 300,
      signing: rs256Signing(),
    })
    const { payload } = await verifyRs256(token, publicJwk, POWERSYNC_DEFAULT_AUDIENCE)
    expect((payload.exp as number) - (payload.iat as number)).toBe(300)
    expect(payload.device_id).toBeNull()
  })

  it("rejects a token minted for another audience", async () => {
    const { token } = await createPowerSyncToken({
      userId: USER_ID,
      orgId: ORG_ID,
      deviceId: DEVICE_ID,
      now: NOW,
      signing: rs256Signing(),
    })
    await expect(
      verifyRs256(token, publicJwk, "https://some-instance.powersync.example")
    ).rejects.toThrow("wrong audience")
  })

  it("rejects an expired token", async () => {
    const { token } = await createPowerSyncToken({
      userId: USER_ID,
      orgId: ORG_ID,
      deviceId: DEVICE_ID,
      now: NOW,
      signing: rs256Signing(),
    })
    await expect(
      verifyRs256(
        token,
        publicJwk,
        POWERSYNC_DEFAULT_AUDIENCE,
        new Date(NOW.getTime() + 901_000)
      )
    ).rejects.toThrow("token expired")
  })

  it("refuses HS256 without the explicit dev opt-in", async () => {
    await expect(
      createPowerSyncToken({
        userId: USER_ID,
        orgId: ORG_ID,
        deviceId: DEVICE_ID,
        now: NOW,
        signing: {
          mode: "hs256",
          audience: POWERSYNC_DEFAULT_AUDIENCE,
          hs256Secret: "dev-secret",
        },
      })
    ).rejects.toThrow("dev-only")
    expect(
      resolvePowerSyncSigning({
        signingMode: "hs256",
        privateKey: "dev-secret",
      }).ok
    ).toBe(false)
  })

  it("still mints HS256 behind the dev flags (dev-only path)", async () => {
    const { token } = await createPowerSyncToken({
      userId: USER_ID,
      orgId: ORG_ID,
      deviceId: DEVICE_ID,
      now: NOW,
      signing: {
        mode: "hs256",
        audience: POWERSYNC_DEFAULT_AUDIENCE,
        hs256Secret: "dev-secret",
        allowDevAuth: true,
      },
    })
    const [headerPart, payloadPart, signaturePart] = token.split(".")
    const header = JSON.parse(Buffer.from(headerPart ?? "", "base64url").toString("utf8"))
    expect(header.alg).toBe("HS256")
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("dev-secret"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    )
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      Buffer.from(signaturePart ?? "", "base64url"),
      new TextEncoder().encode(`${headerPart}.${payloadPart}`)
    )
    expect(valid).toBe(true)
  })
})

describe("issuePowerSyncToken", () => {
  it("returns NOT_CONFIGURED when no signing key is configured", async () => {
    const result = await issuePowerSyncToken(
      {},
      { userId: USER_ID, orgId: ORG_ID, deviceId: DEVICE_ID }
    )
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("SYNC_POWERSYNC_NOT_CONFIGURED")
    }
  })

  it("returns NOT_CONFIGURED for RS256 without a kid", async () => {
    const result = await issuePowerSyncToken(
      { privateKeyJwk: privateJwk },
      { userId: USER_ID, orgId: ORG_ID, deviceId: DEVICE_ID }
    )
    expect(result.success).toBe(false)
  })

  it("returns NOT_CONFIGURED for a non-RSA private JWK", async () => {
    const result = await issuePowerSyncToken(
      {
        privateKeyJwk: { kty: "oct", k: "AAECAwQFBgcICQoLDA0ODw==" } as JsonWebKey,
        kid: KID,
      },
      { userId: USER_ID, orgId: ORG_ID, deviceId: DEVICE_ID }
    )
    expect(result.success).toBe(false)
  })

  it("accepts the private JWK as a raw JSON string (the env-var form)", async () => {
    const config: PowerSyncConfig = {
      privateKeyJwk: JSON.stringify(privateJwk),
      kid: KID,
      endpoint: "https://example.powersync.example",
    }
    const result = await issuePowerSyncToken(config, {
      userId: USER_ID,
      orgId: ORG_ID,
      deviceId: DEVICE_ID,
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.endpoint).toBe("https://example.powersync.example")
      expect(result.data.streams).toEqual([
        "sync_reference",
        "sync_sales_orders",
        "sync_documents",
        "sync_stock",
      ])
    }
  })

  it("issues a token whose response validates against PowerSyncTokenResponseSchema", async () => {
    const result = await issuePowerSyncToken(
      { privateKeyJwk: privateJwk, kid: KID },
      { userId: USER_ID, orgId: ORG_ID, deviceId: DEVICE_ID }
    )
    expect(result.success).toBe(true)
    if (result.success) {
      const parsed = PowerSyncTokenResponseSchema.safeParse(result.data)
      expect(parsed.success).toBe(true)
      const { payload } = await verifyRs256(
        result.data.token,
        publicJwk,
        POWERSYNC_DEFAULT_AUDIENCE,
        new Date()
      )
      expect(payload.aud).toBe(POWERSYNC_DEFAULT_AUDIENCE)
    }
  })
})

describe("PowerSync config validation", () => {
  const baseEnv = () => ({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://user:pass@localhost:5432/avuny_test",
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    VERIFICATION_TOKEN_SECRET: "b".repeat(32),
    OTP_SECRET: "c".repeat(32),
    AUDIT_HMAC_SECRET: "d".repeat(32),
    RESEND_API_KEY: "test-resend-key",
    EMAIL_FROM: "test@example.com",
  })

  it("defaults to rs256, audience avuny-powersync, TTL 900, dev auth off", () => {
    const config = loadConfig(baseEnv())
    expect(config.POWERSYNC_SIGNING_MODE).toBe("rs256")
    expect(config.POWERSYNC_AUDIENCE).toBe("avuny-powersync")
    expect(config.POWERSYNC_TOKEN_TTL_SECONDS).toBe(900)
    expect(config.ALLOW_DEV_POWERSYNC_AUTH).toBe(false)
  })

  it("refuses HS256 in production without the explicit dev opt-in", () => {
    expect(() =>
      loadConfig({ ...baseEnv(), NODE_ENV: "production", POWERSYNC_SIGNING_MODE: "hs256" })
    ).toThrow("hs256")
  })

  it("allows HS256 in production only with the explicit dev opt-in set", () => {
    const config = loadConfig({
      ...baseEnv(),
      NODE_ENV: "production",
      POWERSYNC_SIGNING_MODE: "hs256",
      ALLOW_DEV_POWERSYNC_AUTH: "true",
      POWERSYNC_PRIVATE_KEY: "dev-secret",
    })
    expect(config.POWERSYNC_SIGNING_MODE).toBe("hs256")
  })

  it("refuses a private JWK that is not valid JSON, not RSA, or missing the kid", () => {
    expect(() =>
      loadConfig({ ...baseEnv(), POWERSYNC_PRIVATE_KEY_JWK: "not-json" })
    ).toThrow("POWERSYNC_PRIVATE_KEY_JWK")
    expect(() =>
      loadConfig({
        ...baseEnv(),
        POWERSYNC_PRIVATE_KEY_JWK: JSON.stringify({ kty: "oct", k: "AA==" }),
        POWERSYNC_KID: KID,
      })
    ).toThrow("POWERSYNC_PRIVATE_KEY_JWK")
    expect(() =>
      loadConfig({
        ...baseEnv(),
        POWERSYNC_PRIVATE_KEY_JWK: JSON.stringify(privateJwk),
      })
    ).toThrow("POWERSYNC_KID")
  })

  it("accepts a valid RSA private JWK with a kid", () => {
    const config = loadConfig({
      ...baseEnv(),
      POWERSYNC_PRIVATE_KEY_JWK: JSON.stringify(privateJwk),
      POWERSYNC_KID: KID,
    })
    expect(config.POWERSYNC_KID).toBe(KID)
  })
})
