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

/**
 * An in-memory stand-in for the `SITE_MEDIA` binding, shaped like R2 rather than like this module's
 * own store. The integration test hands it to the routes the way the Worker does, so the adapter
 * above runs for real instead of being replaced by a double with a different shape.
 */
export const createMemoryR2Bucket = (): R2BucketLike & { readonly keys: string[] } => {
  const objects = new Map<string, StoredSiteMedia>()
  const read = (bytes: Uint8Array) => {
    const copy = new Uint8Array(bytes)
    return async () => copy.buffer as ArrayBuffer
  }
  return {
    get keys() {
      return [...objects.keys()]
    },
    put: async (key, value, options) => {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(value)
      objects.set(key, {
        bytes: new Uint8Array(bytes),
        contentType: options?.httpMetadata?.contentType ?? null,
      })
    },
    get: async (key) => {
      const found = objects.get(key)
      if (!found) return null
      const arrayBuffer = read(found.bytes)
      return found.contentType
        ? { arrayBuffer, httpMetadata: { contentType: found.contentType } }
        : { arrayBuffer }
    },
    delete: async (key) => {
      objects.delete(key)
    },
  }
}
