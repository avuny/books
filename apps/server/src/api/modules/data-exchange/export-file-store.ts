/**
 * ExportFileStore (architecture.md, phase 15): where generated export chunks live. The Postgres
 * `export_files` table is one implementation today; R2 is another. Only the store changes, the
 * job logic does not. This file holds the interface, an in-memory fake for tests and an R2 store
 * written against a minimal bucket interface, so it runs without any Cloudflare resource.
 */

export interface ExportFileStore {
  /** Stores a chunk. A chunk number that already exists is kept, so a retried call is safe. */
  putChunk(orgId: string, jobId: string, chunkNo: number, bytes: Uint8Array): Promise<void>
  getChunk(orgId: string, jobId: string, chunkNo: number): Promise<Uint8Array | null>
  /** Deletes one chunk. Succeeds when it is already gone. */
  deleteChunk(orgId: string, jobId: string, chunkNo: number): Promise<void>
  /** Deletes every chunk of one job. Returns how many were removed. */
  deleteJob(orgId: string, jobId: string): Promise<number>
}

/** Object key. Org first so a bucket lifecycle rule or an org wipe can target a prefix. */
export const exportChunkKey = (orgId: string, jobId: string, chunkNo: number): string => `exports/${orgId}/${jobId}/${String(chunkNo).padStart(6, "0")}`
export const exportJobPrefix = (orgId: string, jobId: string): string => `exports/${orgId}/${jobId}/`

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/
function checkIds(orgId: string, jobId: string): void {
  if (!SAFE_ID.test(orgId) || !SAFE_ID.test(jobId)) throw new Error("Unsafe id for a file store key")
}

export function createMemoryFileStore(): ExportFileStore & { size(): number } {
  const m = new Map<string, Uint8Array>()
  return {
    async putChunk(orgId, jobId, chunkNo, bytes) {
      checkIds(orgId, jobId)
      const k = exportChunkKey(orgId, jobId, chunkNo)
      if (!m.has(k)) m.set(k, new Uint8Array(bytes))
    },
    async getChunk(orgId, jobId, chunkNo) {
      checkIds(orgId, jobId)
      return m.get(exportChunkKey(orgId, jobId, chunkNo)) ?? null
    },
    async deleteChunk(orgId, jobId, chunkNo) {
      checkIds(orgId, jobId)
      m.delete(exportChunkKey(orgId, jobId, chunkNo))
    },
    async deleteJob(orgId, jobId) {
      checkIds(orgId, jobId)
      const p = exportJobPrefix(orgId, jobId)
      let n = 0
      for (const k of [...m.keys()]) if (k.startsWith(p)) (m.delete(k), n++)
      return n
    },
    size: () => m.size,
  }
}

/** The part of an R2 bucket binding this store uses. A real binding satisfies it. */
export interface R2BucketLike {
  put(key: string, value: Uint8Array, options?: { onlyIf?: { etagDoesNotMatch?: string } }): Promise<unknown>
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>
  list(options: { prefix: string; limit?: number }): Promise<{ objects: { key: string }[] }>
  delete(keys: string | string[]): Promise<void>
}

export function createR2FileStore(bucket: R2BucketLike): ExportFileStore {
  return {
    async putChunk(orgId, jobId, chunkNo, bytes) {
      checkIds(orgId, jobId)
      // etagDoesNotMatch "*" means: write only when the key does not exist yet.
      await bucket.put(exportChunkKey(orgId, jobId, chunkNo), bytes, { onlyIf: { etagDoesNotMatch: "*" } })
    },
    async getChunk(orgId, jobId, chunkNo) {
      checkIds(orgId, jobId)
      const o = await bucket.get(exportChunkKey(orgId, jobId, chunkNo))
      return o ? new Uint8Array(await o.arrayBuffer()) : null
    },
    async deleteChunk(orgId, jobId, chunkNo) {
      checkIds(orgId, jobId)
      await bucket.delete(exportChunkKey(orgId, jobId, chunkNo))
    },
    async deleteJob(orgId, jobId) {
      checkIds(orgId, jobId)
      // List from the start each round: deleted keys leave the listing, so no cursor is carried over a delete.
      let n = 0
      for (;;) {
        const page = await bucket.list({ prefix: exportJobPrefix(orgId, jobId), limit: 500 })
        const keys = page.objects.map((o) => o.key)
        if (keys.length === 0) break
        await bucket.delete(keys)
        n += keys.length
      }
      return n
    },
  }
}

/**
 * S3-compatible store (s3-client.ts). Same keys as the R2 store. A put overwrites: a retried step writes the
 * same bytes to the same key, so overwriting is safe and no conditional header is needed (providers differ on those).
 */
export function createS3FileStore(client: { put(key: string, body: Uint8Array): Promise<void>; get(key: string): Promise<Uint8Array | null>; delete(key: string): Promise<void>; list(prefix: string, limit: number): Promise<string[]> }): ExportFileStore {
  return {
    async putChunk(orgId, jobId, chunkNo, bytes) {
      checkIds(orgId, jobId)
      await client.put(exportChunkKey(orgId, jobId, chunkNo), bytes)
    },
    async getChunk(orgId, jobId, chunkNo) {
      checkIds(orgId, jobId)
      return client.get(exportChunkKey(orgId, jobId, chunkNo))
    },
    async deleteChunk(orgId, jobId, chunkNo) {
      checkIds(orgId, jobId)
      await client.delete(exportChunkKey(orgId, jobId, chunkNo))
    },
    async deleteJob(orgId, jobId) {
      checkIds(orgId, jobId)
      // One list call and up to 40 deletes per call (free plan: 50 subrequests). Call again for the rest.
      const keys = await client.list(exportJobPrefix(orgId, jobId), 40)
      for (const k of keys) await client.delete(k)
      return keys.length
    },
  }
}
