import { revalidatePath } from "next/cache"
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from "payload"

function safeRevalidate(paths: string[]) {
  try {
    for (const p of paths) {
      revalidatePath(p, "layout")
    }
  } catch {
    // Ignore when invoked outside a Next.js request/server lifecycle (e.g. CLI seed scripts)
  }
}

export function createCollectionRevalidateHooks(paths: string[] = ["/en", "/ar"]): {
  afterChange: CollectionAfterChangeHook[]
  afterDelete: CollectionAfterDeleteHook[]
} {
  return {
    afterChange: [
      ({ doc }) => {
        safeRevalidate(paths)
        return doc
      },
    ],
    afterDelete: [
      ({ doc }) => {
        safeRevalidate(paths)
        return doc
      },
    ],
  }
}

export function createGlobalRevalidateHook(paths: string[] = ["/en", "/ar"]): GlobalAfterChangeHook {
  return ({ doc }) => {
    safeRevalidate(paths)
    return doc
  }
}
