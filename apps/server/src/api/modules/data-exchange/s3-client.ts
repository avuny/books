/**
 * Minimal S3-compatible client (AWS Signature Version 4) on `fetch` and Web Crypto. No SDK: the AWS SDK is
 * large for a Worker and every request here costs one subrequest (free plan: 50 per invocation), so the
 * client does exactly one HTTP call per operation. Works with AWS S3, Cloudflare R2's S3 API, MinIO,
 * Backblaze B2, Wasabi, DigitalOcean Spaces and other providers that speak path-style or virtual-host S3.
 * Only the operations the export file store needs: put, get, delete, list.
 */

export interface S3Config {
  /** Provider endpoint, for example https://s3.eu-west-1.amazonaws.com or https://minio.example.com */
  endpoint: string
  bucket: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  /** https://endpoint/bucket/key (true) or https://bucket.endpoint/key (false). */
  pathStyle: boolean
  /**
   * Sign the SHA-256 of the body. Off by default: over HTTPS the payload is sent as UNSIGNED-PAYLOAD, which saves
   * hashing every chunk in JavaScript (Workers Free plan CPU). Turn on for a provider that refuses unsigned payloads.
   */
  signPayload?: boolean
}

export interface S3Deps {
  fetch?: typeof fetch
  now?: () => Date
}

const enc = new TextEncoder()
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("")
const sha256Hex = async (data: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", (typeof data === "string" ? enc.encode(data) : data) as BufferSource))

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  return crypto.subtle.sign("HMAC", k, enc.encode(data))
}

/** RFC 3986 encoding as SigV4 wants it (every byte except unreserved is %XX). */
const uriEncode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export class S3Error extends Error {
  constructor(
    readonly status: number,
    readonly op: string
  ) {
    super(`S3 ${op} failed with status ${status}`)
  }
}

export interface S3Client {
  put(key: string, body: Uint8Array): Promise<void>
  /** Null when the object does not exist. */
  get(key: string): Promise<Uint8Array | null>
  /** Succeeds when the object is already gone. */
  delete(key: string): Promise<void>
  /** One page, at most `limit` keys. */
  list(prefix: string, limit: number): Promise<string[]>
}

export function createS3Client(cfg: S3Config, deps: S3Deps = {}): S3Client {
  const doFetch = deps.fetch ?? fetch
  const now = deps.now ?? (() => new Date())
  const base = new URL(cfg.endpoint)
  if (!cfg.pathStyle) base.hostname = `${cfg.bucket}.${base.hostname}`

  async function send(op: string, method: string, key: string, query: Record<string, string>, body?: Uint8Array): Promise<Response> {
    const path = cfg.pathStyle ? `/${cfg.bucket}${key ? `/${key}` : ""}` : `/${key}`
    const canonicalPath = path.split("/").map(uriEncode).join("/")
    const q = Object.entries(query)
      .map(([k, v]) => [uriEncode(k), uriEncode(v)] as const)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    const canonicalQuery = q.map(([k, v]) => `${k}=${v}`).join("&")

    const t = now()
    const amzDate = t.toISOString().replace(/[:-]|\.\d{3}/g, "")
    const day = amzDate.slice(0, 8)
    const unsigned = body !== undefined && !cfg.signPayload && base.protocol === "https:"
    const payloadHash = unsigned ? "UNSIGNED-PAYLOAD" : await sha256Hex(body ?? "")

    const headers: Record<string, string> = { host: base.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate }
    const names = Object.keys(headers).sort()
    const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join("")
    const signedHeaders = names.join(";")
    const canonicalRequest = [method, canonicalPath, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join("\n")
    const scope = `${day}/${cfg.region}/s3/aws4_request`
    const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonicalRequest)].join("\n")
    const kDate = await hmac(enc.encode(`AWS4${cfg.secretAccessKey}`), day)
    const kRegion = await hmac(kDate, cfg.region)
    const kService = await hmac(kRegion, "s3")
    const kSigning = await hmac(kService, "aws4_request")
    const signature = hex(await hmac(kSigning, stringToSign))

    const url = `${base.protocol}//${base.host}${canonicalPath}${canonicalQuery ? `?${canonicalQuery}` : ""}`
    const res = await doFetch(url, {
      method,
      body: body as BodyInit | undefined,
      headers: {
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    })
    return res
  }

  return {
    async put(key, body) {
      const res = await send("put", "PUT", key, {}, body)
      if (!res.ok) throw new S3Error(res.status, "put")
    },
    async get(key) {
      const res = await send("get", "GET", key, {})
      if (res.status === 404) return null
      if (!res.ok) throw new S3Error(res.status, "get")
      return new Uint8Array(await res.arrayBuffer())
    },
    async delete(key) {
      const res = await send("delete", "DELETE", key, {})
      if (!res.ok && res.status !== 404) throw new S3Error(res.status, "delete")
    },
    async list(prefix, limit) {
      const res = await send("list", "GET", "", { "list-type": "2", prefix, "max-keys": String(limit) })
      if (!res.ok) throw new S3Error(res.status, "list")
      const xml = await res.text()
      return [...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map((m) => m[1]!.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    },
  }
}

/** Reads the S3 settings from the environment. Returns null when none is set (database storage stays the default). */
export function s3ConfigFromEnv(env: Record<string, string | undefined>): { config: S3Config } | { error: string } | null {
  const keys = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const
  const set = keys.filter((k) => env[k]?.trim())
  if (set.length === 0) return null
  if (set.length < keys.length) {
    return { error: `S3 storage is half configured, missing: ${keys.filter((k) => !env[k]?.trim()).join(", ")}` }
  }
  const endpoint = env.S3_ENDPOINT!.trim()
  try {
    new URL(endpoint)
  } catch {
    return { error: "S3_ENDPOINT is not a valid URL" }
  }
  const flag = (v: string | undefined, d: boolean) => (v === undefined || v.trim() === "" ? d : ["1", "true", "yes"].includes(v.trim().toLowerCase()))
  return {
    config: {
      endpoint,
      bucket: env.S3_BUCKET!.trim(),
      region: env.S3_REGION?.trim() || "auto",
      accessKeyId: env.S3_ACCESS_KEY_ID!.trim(),
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!.trim(),
      pathStyle: flag(env.S3_PATH_STYLE, true),
      signPayload: flag(env.S3_SIGN_PAYLOAD, false),
    },
  }
}
