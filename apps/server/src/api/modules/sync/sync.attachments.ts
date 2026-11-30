import {
  SYNC_ATTACHMENT_ALLOWED_TYPES,
  SYNC_ATTACHMENT_MAX_BYTES,
  SYNC_ATTACHMENT_PRESIGN_TTL_SECONDS,
  SyncErrorCode as Code,
  syncTranslationsEn,
  type PresignAttachmentRequest,
  type PresignAttachmentResponse,
} from "@avuny/contracts/sync"
import { config } from "../../../config.js"
import { fail, ok, type Result } from "@avuny/utils"

type SyncCode = Code | "ROLE_PERMISSION_DENIED"

const message = (code: Code) => syncTranslationsEn.errors[code]

/**
 * Attachment presigning — greenfield (Phase 2). No presign helper,
 * bucket binding, or S3 SDK exists in this repo: STORAGE_* is only
 * config (S3-compatible endpoint / bucket / key / secret, plus
 * AVATAR_MAX_BYTES 2 MiB). So this module signs by hand.
 *
 * Signing uses Web Crypto (`crypto.subtle`, HMAC-SHA256) — no
 * dependency, and it runs on Cloudflare Workers as well as Node.
 * The URL is a SigV4 presigned PUT with `UNSIGNED-PAYLOAD` (the
 * client streams the bytes; the server cannot know their hash at
 * presign time). The object key is server-chosen and tenant-scoped
 * (`orgs/{orgId}/sync-attachments/{uuid}/{fileName}`) — the client
 * never supplies a path, so one tenant cannot write into another's
 * prefix. The server verifies size / type / tenant HERE, on
 * presign; the object itself is verified again when it is later
 * attached to a document (Phase 3 confirm step — there is no
 * server-side confirm endpoint yet, so an uploaded object is
 * unreferenced until then).
 *
 * `region` defaults to `us-east-1`: S3-compatible stores that do
 * not care about regions accept any value, and the region only
 * enters the signature scope. Endpoint styles: path-style
 * (`{endpoint}/{bucket}/{key}`) is used because several S3
 * compatibles (MinIO, R2 with a custom domain) do not do virtual-
 * hosted style reliably.
 */

export interface StorageConfig {
  endpoint?: string
  bucket?: string
  accessKey?: string
  secretKey?: string
}

const readStorageConfig = (): StorageConfig => ({
  endpoint: config.STORAGE_ENDPOINT,
  bucket: config.STORAGE_BUCKET,
  accessKey: config.STORAGE_ACCESS_KEY,
  secretKey: config.STORAGE_SECRET_KEY,
})

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")

const hmac = async (
  key: ArrayBuffer | string,
  data: string
): Promise<ArrayBuffer> => {
  const keyBuf =
    typeof key === "string"
      ? new TextEncoder().encode(key)
      : key
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBuf as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data))
}

const sha256Hex = async (data: string): Promise<string> =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data)))

const sanitizeFileName = (name: string): string => {
  const base = name.split(/[\\/]/).pop() ?? "file"
  const clean = base.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "")
  return clean.slice(0, 100) || "file"
}

const uuid = (): string =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0")}`

/**
 * Build a SigV4 presigned PUT URL. Pure except for the clock (pass
 * `now` in tests): given endpoint/bucket/keys it returns the URL,
 * so the signing itself is unit-testable without storage.
 */
export async function createPresignedPutUrl(input: {
  endpoint: string
  bucket: string
  accessKey: string
  secretKey: string
  key: string
  contentType: string
  expiresSeconds?: number
  now?: Date
}): Promise<{ uploadUrl: string; expiresAt: Date }> {
  const now = input.now ?? new Date()
  const expires = input.expiresSeconds ?? SYNC_ATTACHMENT_PRESIGN_TTL_SECONDS
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
  const dateStamp = amzDate.slice(0, 8)
  const region = "us-east-1"
  const service = "s3"

  const endpoint = input.endpoint.replace(/\/$/, "")
  const host = new URL(endpoint).host
  const canonicalUri = `/${input.bucket}/${input.key
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`
  const credential = `${input.accessKey}/${dateStamp}/${region}/${service}/aws4_request`
  const query = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": credential,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "host;x-amz-content-sha256",
  })
  // Canonical query string: sorted by name, URI-encoded (AWS shows
  // the credential as AKID%2Fdate%2Fregion%2Fs3%2Faws4_request —
  // the %2F form is what S3 re-canonicalizes to when verifying).
  const canonicalQueryString = query.toString().split("&").sort().join("&")
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:UNSIGNED-PAYLOAD\n`
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    "host;x-amz-content-sha256",
    "UNSIGNED-PAYLOAD",
  ].join("\n")
  const scope = `${dateStamp}/${region}/${service}/aws4_request`
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n")
  const kDate = await hmac(`AWS4${input.secretKey}`, dateStamp)
  const kRegion = await hmac(kDate, region)
  const kService = await hmac(kRegion, service)
  const kSigning = await hmac(kService, "aws4_request")
  const signature = hex(await hmac(kSigning, stringToSign))
  const uploadUrl = `${endpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`
  return { uploadUrl, expiresAt: new Date(now.getTime() + expires * 1000) }
}

export function createAttachmentService(
  deps: { storageConfig?: () => StorageConfig } = {}
) {
  const readConfig = deps.storageConfig ?? readStorageConfig
  // A config that fails to load (missing env in tests, misconfigured
  // server) is "not configured", not a 500: presign reports 503.
  const safeReadConfig = (): StorageConfig => {
    try {
      return readConfig()
    } catch {
      return {}
    }
  }

  return {
    /**
     * POST /sync/attachments/presign. Verifies, in order: storage
     * is configured (503), size ≤ 10 MiB (422), type allow-listed
     * (422). The key is tenant-scoped and server-chosen; the phone
     * PUTs the raw bytes with Content-Type set, then queues the key
     * for the Phase 3 confirm step.
     */
    async presign(
      orgId: string,
      input: PresignAttachmentRequest
    ): Promise<Result<PresignAttachmentResponse, SyncCode>> {
      const storage = safeReadConfig()
      if (
        !storage.endpoint ||
        !storage.bucket ||
        !storage.accessKey ||
        !storage.secretKey
      ) {
        return fail({
          error: Code.SYNC_ATTACHMENT_NOT_CONFIGURED,
          msg: message(Code.SYNC_ATTACHMENT_NOT_CONFIGURED),
        })
      }
      if (input.sizeBytes > SYNC_ATTACHMENT_MAX_BYTES) {
        return fail({
          error: Code.SYNC_ATTACHMENT_TOO_LARGE,
          msg: message(Code.SYNC_ATTACHMENT_TOO_LARGE),
        })
      }
      if (
        !(SYNC_ATTACHMENT_ALLOWED_TYPES as readonly string[]).includes(
          input.contentType
        )
      ) {
        return fail({
          error: Code.SYNC_ATTACHMENT_TYPE_NOT_ALLOWED,
          msg: message(Code.SYNC_ATTACHMENT_TYPE_NOT_ALLOWED),
        })
      }
      const key = `orgs/${orgId}/sync-attachments/${uuid()}/${sanitizeFileName(input.fileName)}`
      const { uploadUrl, expiresAt } = await createPresignedPutUrl({
        endpoint: storage.endpoint,
        bucket: storage.bucket,
        accessKey: storage.accessKey,
        secretKey: storage.secretKey,
        key,
        contentType: input.contentType,
      })
      return ok({
        data: {
          uploadUrl,
          key,
          expiresAt: expiresAt.toISOString(),
          maxBytes: SYNC_ATTACHMENT_MAX_BYTES,
        },
        msg: "Upload URL created",
      })
    },
  }
}

export type AttachmentService = ReturnType<typeof createAttachmentService>
