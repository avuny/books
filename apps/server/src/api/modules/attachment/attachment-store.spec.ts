import { describe, expect, it } from "vitest"
import { createMemoryAttachmentStore } from "./attachment-store.js"

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"

describe("memory attachment store", () => {
  it("puts, gets and deletes", async () => {
    const s = createMemoryAttachmentStore()
    await s.put(ORG_A, ID, Uint8Array.from([1, 2, 3]))
    expect([...(await s.get(ORG_A, ID))!]).toEqual([1, 2, 3])
    await s.delete(ORG_A, ID)
    expect(await s.get(ORG_A, ID)).toBeNull()
    await s.delete(ORG_A, ID)
  })

  it("keeps organizations apart and replaces on a second put", async () => {
    const s = createMemoryAttachmentStore()
    await s.put(ORG_A, ID, Uint8Array.from([1]))
    expect(await s.get(ORG_B, ID)).toBeNull()
    await s.put(ORG_A, ID, Uint8Array.from([9, 9]))
    expect([...(await s.get(ORG_A, ID))!]).toEqual([9, 9])
    expect(s.size()).toBe(1)
  })

  it("refuses unsafe ids", async () => {
    const s = createMemoryAttachmentStore()
    await expect(s.put("../x", ID, new Uint8Array(1))).rejects.toThrow()
  })
  it("deletes many at once and leaves the rest", async () => {
    const s = createMemoryAttachmentStore()
    const ID2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
    await s.put(ORG_A, ID, Uint8Array.from([1]))
    await s.put(ORG_A, ID2, Uint8Array.from([2]))
    await s.deleteMany(ORG_A, [ID, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"])
    expect(await s.get(ORG_A, ID)).toBeNull()
    expect([...(await s.get(ORG_A, ID2))!]).toEqual([2])
  })
})
