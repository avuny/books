/**
 * Where a stored original lives.
 *
 * The Worker binds an R2 bucket as `SITE_MEDIA`; tests and the local stack pass an in-memory
 * store. Keeping this an interface means the upload rules (type, size, dimensions, alt text) are
 * tested without a bucket, and the bucket can be swapped without touching them.
 */

export interface StoredSiteMedia {
  bytes: Uint8Array
  contentType: string | null
}

export interface SiteMediaStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>
  get(key: string): Promise<StoredSiteMedia | null>
  delete(key: string): Promise<void>
}

/**
 * The part of an R2 bucket binding this module uses. Declared here rather than imported so the
 * module does not depend on Cloudflare's global types.
 */
export interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>
    httpMetadata?: { contentType?: string }
  } | null>
  delete(key: string): Promise<void>
}

export const createR2SiteMediaStore = (bucket: R2BucketLike): SiteMediaStore => ({
  put: async (key, bytes, contentType) => {
    await bucket.put(key, bytes, { httpMetadata: { contentType } })
  },
  get: async (key) => {
    const object = await bucket.get(key)
    if (!object) return null
    return {
      bytes: new Uint8Array(await object.arrayBuffer()),
      contentType: object.httpMetadata?.contentType ?? null,
    }
  },
  delete: async (key) => {
    await bucket.delete(key)
  },
})

/** In-memory store for tests and the local stack. Keys are the object keys the service builds. */
export const createMemorySiteMediaStore = (): SiteMediaStore & {
  readonly keys: string[]
} => {
  const objects = new Map<string, StoredSiteMedia>()
  return {
    get keys() {
      return [...objects.keys()]
    },
    put: async (key, bytes, contentType) => {
      objects.set(key, { bytes: new Uint8Array(bytes), contentType })
    },
    get: async (key) => {
      const found = objects.get(key)
      return found ? { bytes: new Uint8Array(found.bytes), contentType: found.contentType } : null
    },
    delete: async (key) => {
      objects.delete(key)
    },
  }
}
