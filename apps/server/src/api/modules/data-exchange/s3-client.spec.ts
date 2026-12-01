import { describe, expect, it, vi } from "vitest"
import { createS3Client, s3ConfigFromEnv, S3Error, type S3Config } from "./s3-client.js"
import { createS3FileStore } from "./export-file-store.js"

const cfg: S3Config = { endpoint: "https://s3.example.com", bucket: "bucket", region: "us-east-1", accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", pathStyle: true }
const fixed = () => new Date("2026-12-01T12:00:00Z")

describe("S3 client signing", () => {
  it("signs a GET with SigV4 (signature checked against an independent computation)", async () => {
    const fetchFn = vi.fn(async () => new Response("hello", { status: 200 }))
    const client = createS3Client(cfg, { fetch: fetchFn as never, now: fixed })
    const got = await client.get("exports/org/job/000000")
    expect(new TextDecoder().decode(got!)).toBe("hello")
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }]
    expect(url).toBe("https://s3.example.com/bucket/exports/org/job/000000")
    expect(init.method).toBe("GET")
    expect(init.headers["x-amz-date"]).toBe("20261201T120000Z")
    expect(init.headers.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20261201/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=8402624b09aadeb1f30b81ed5d2128676e3bbc559d8849a587706a2853df1fd5"
    )
  })
  it("sends the body of a PUT unsigned over https, and signed when asked or over http", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 200 }))
    await createS3Client(cfg, { fetch: fetchFn as never, now: fixed }).put("k", new Uint8Array([1, 2, 3]))
    expect((fetchFn.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers["x-amz-content-sha256"]).toBe("UNSIGNED-PAYLOAD")
    await createS3Client({ ...cfg, signPayload: true }, { fetch: fetchFn as never, now: fixed }).put("k", new Uint8Array([1, 2, 3]))
    expect((fetchFn.mock.calls[1] as unknown as [string, { headers: Record<string, string> }])[1].headers["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/)
    await createS3Client({ ...cfg, endpoint: "http://localhost:9000" }, { fetch: fetchFn as never, now: fixed }).put("k", new Uint8Array([1]))
    expect((fetchFn.mock.calls[2] as unknown as [string, { headers: Record<string, string> }])[1].headers["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/)
  })
  it("uses virtual-host addressing when path style is off", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 200 }))
    await createS3Client({ ...cfg, pathStyle: false }, { fetch: fetchFn as never, now: fixed }).put("a/b", new Uint8Array([1]))
    expect((fetchFn.mock.calls[0] as unknown as [string])[0]).toBe("https://bucket.s3.example.com/a/b")
  })
  it("returns null for a missing object, throws on other errors, and delete tolerates a missing object", async () => {
    const status = (n: number) => createS3Client(cfg, { fetch: (async () => new Response("", { status: n })) as never, now: fixed })
    expect(await status(404).get("k")).toBeNull()
    await expect(status(403).get("k")).rejects.toBeInstanceOf(S3Error)
    await expect(status(500).put("k", new Uint8Array([1]))).rejects.toThrow(/status 500/)
    await expect(status(404).delete("k")).resolves.toBeUndefined()
    await expect(status(403).delete("k")).rejects.toBeInstanceOf(S3Error)
  })
  it("lists keys from the XML answer", async () => {
    const xml = "<ListBucketResult><Contents><Key>exports/a/b/000000</Key></Contents><Contents><Key>exports/a/b/000001</Key></Contents></ListBucketResult>"
    const fetchFn = vi.fn(async () => new Response(xml, { status: 200 }))
    const keys = await createS3Client(cfg, { fetch: fetchFn as never, now: fixed }).list("exports/a/b/", 40)
    expect(keys).toEqual(["exports/a/b/000000", "exports/a/b/000001"])
    expect((fetchFn.mock.calls[0] as unknown as [string])[0]).toBe("https://s3.example.com/bucket?list-type=2&max-keys=40&prefix=exports%2Fa%2Fb%2F")
  })
})

describe("S3 file store", () => {
  const fake = () => {
    const m = new Map<string, Uint8Array>()
    return {
      m,
      put: async (k: string, b: Uint8Array) => void m.set(k, b),
      get: async (k: string) => m.get(k) ?? null,
      delete: async (k: string) => void m.delete(k),
      list: async (p: string, n: number) => [...m.keys()].filter((k) => k.startsWith(p)).slice(0, n),
    }
  }
  it("puts, gets and deletes chunks under the org and job key", async () => {
    const c = fake()
    const store = createS3FileStore(c)
    await store.putChunk("org-1", "job-1", 0, new Uint8Array([1]))
    await store.putChunk("org-1", "job-1", 1, new Uint8Array([2]))
    expect([...c.m.keys()]).toEqual(["exports/org-1/job-1/000000", "exports/org-1/job-1/000001"])
    expect(await store.getChunk("org-1", "job-1", 1)).toEqual(new Uint8Array([2]))
    await store.deleteChunk("org-1", "job-1", 1)
    expect(await store.getChunk("org-1", "job-1", 1)).toBeNull()
    expect(await store.deleteJob("org-1", "job-1")).toBe(1)
  })
  it("refuses an unsafe id", async () => {
    await expect(createS3FileStore(fake()).putChunk("../x", "job", 0, new Uint8Array())).rejects.toThrow(/Unsafe id/)
  })
})

describe("S3 settings from the environment", () => {
  const all = { S3_ENDPOINT: "https://s3.example.com", S3_BUCKET: "b", S3_ACCESS_KEY_ID: "k", S3_SECRET_ACCESS_KEY: "s" }
  it("is off when nothing is set, so the database stays the default", () => {
    expect(s3ConfigFromEnv({})).toBeNull()
    expect(s3ConfigFromEnv({ S3_REGION: "eu" })).toBeNull()
  })
  it("reads a full setting with defaults", () => {
    expect(s3ConfigFromEnv(all)).toEqual({ config: { endpoint: "https://s3.example.com", bucket: "b", region: "auto", accessKeyId: "k", secretAccessKey: "s", pathStyle: true, signPayload: false } })
    expect(s3ConfigFromEnv({ ...all, S3_REGION: "eu-west-1", S3_PATH_STYLE: "false", S3_SIGN_PAYLOAD: "true" })).toMatchObject({ config: { region: "eu-west-1", pathStyle: false, signPayload: true } })
  })
  it("reports a half configured or invalid setting instead of guessing", () => {
    expect(s3ConfigFromEnv({ S3_BUCKET: "b" })).toMatchObject({ error: expect.stringContaining("S3_ENDPOINT") })
    expect(s3ConfigFromEnv({ ...all, S3_ENDPOINT: "not a url" })).toMatchObject({ error: "S3_ENDPOINT is not a valid URL" })
  })
})
