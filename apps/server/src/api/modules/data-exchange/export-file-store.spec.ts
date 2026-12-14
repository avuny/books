import { describe, expect, it } from "vitest"
import { createMemoryFileStore, createR2FileStore, exportChunkKey, type ExportFileStore, type R2BucketLike } from "./export-file-store.js"

/** Fake bucket with the R2 semantics this store relies on (onlyIf etagDoesNotMatch "*" keeps existing keys, list pages). */
function fakeBucket(pageSize = 2): R2BucketLike & { keys(): string[] } {
  const m = new Map<string, Uint8Array>()
  return {
    async put(key, value, options) {
      if (options?.onlyIf?.etagDoesNotMatch === "*" && m.has(key)) return null
      m.set(key, new Uint8Array(value))
      return {}
    },
    async get(key) {
      const v = m.get(key)
      return v ? { arrayBuffer: async () => v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer } : null
    },
    async list({ prefix, limit }) {
      const size = Math.min(limit ?? pageSize, pageSize)
      const objects = [...m.keys()].filter((k) => k.startsWith(prefix)).sort().slice(0, size).map((key) => ({ key }))
      return { objects }
    },
    async delete(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) m.delete(k)
    },
    keys: () => [...m.keys()],
  }
}

const stores: [string, () => ExportFileStore][] = [
  ["memory", () => createMemoryFileStore()],
  ["r2 (fake bucket)", () => createR2FileStore(fakeBucket())],
]

describe.each(stores)("ExportFileStore %s", (_n, make) => {
  it("round trips a chunk and returns null for a missing one", async () => {
    const s = make()
    await s.putChunk("org1", "job1", 0, new Uint8Array([1, 2, 3]))
    expect([...(await s.getChunk("org1", "job1", 0))!]).toEqual([1, 2, 3])
    expect(await s.getChunk("org1", "job1", 1)).toBeNull()
  })
  it("keeps the first write of a chunk so a retry is safe", async () => {
    const s = make()
    await s.putChunk("org1", "job1", 0, new Uint8Array([1]))
    await s.putChunk("org1", "job1", 0, new Uint8Array([9]))
    expect([...(await s.getChunk("org1", "job1", 0))!]).toEqual([1])
  })
  it("isolates orgs and deletes only one job, across list pages", async () => {
    const s = make()
    for (let i = 0; i < 5; i++) await s.putChunk("org1", "job1", i, new Uint8Array([i]))
    await s.putChunk("org1", "job2", 0, new Uint8Array([7]))
    await s.putChunk("org2", "job1", 0, new Uint8Array([8]))
    expect(await s.getChunk("org2", "job1", 1)).toBeNull()
    expect(await s.deleteJob("org1", "job1")).toBe(5)
    expect(await s.getChunk("org1", "job1", 0)).toBeNull()
    expect([...(await s.getChunk("org1", "job2", 0))!]).toEqual([7])
    expect([...(await s.getChunk("org2", "job1", 0))!]).toEqual([8])
  })
  it("rejects ids that could escape the key prefix", async () => {
    const s = make()
    await expect(s.putChunk("org1/../x", "job1", 0, new Uint8Array([1]))).rejects.toThrow()
    await expect(s.getChunk("org1", "a/b", 0)).rejects.toThrow()
  })
})

describe("chunk keys", () => {
  it("sort in chunk order", () => {
    expect(exportChunkKey("o", "j", 2) < exportChunkKey("o", "j", 10)).toBe(true)
  })
})
