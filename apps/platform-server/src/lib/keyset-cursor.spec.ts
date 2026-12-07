import { describe, expect, it } from "vitest"
import { decodeKeysetCursor, encodeKeysetCursor } from "./keyset-cursor.js"

const ID = "3f2b8c1e-9d4a-4c7b-8e21-5a6f0b9c1d2e"

describe("keyset cursor", () => {
  it("round-trips the timestamp and the id it was given", () => {
    const at = new Date("2026-12-07T03:14:15.926Z")
    const decoded = decodeKeysetCursor(encodeKeysetCursor(at, ID))
    expect(decoded?.id).toBe(ID)
    expect(decoded?.createdAt.toISOString()).toBe(at.toISOString())
  })

  it("refuses a cursor whose id is not a uuid", () => {
    // The shape a hand-edited or stale cursor takes. It used to reach Postgres and come back as a
    // query error, which the route reported as a 500 instead of the 422 a bad cursor deserves.
    const forged = Buffer.from(`2026-01-01T00:00:00.000Z|abc`).toString(
      "base64url"
    )
    expect(decodeKeysetCursor(forged)).toBeNull()
  })

  it("refuses a cursor whose timestamp does not parse", () => {
    const forged = Buffer.from(`not-a-date|${ID}`).toString("base64url")
    expect(decodeKeysetCursor(forged)).toBeNull()
  })

  it("refuses a cursor with no id at all, and a string that is not a cursor", () => {
    expect(
      decodeKeysetCursor(
        Buffer.from("2026-01-01T00:00:00.000Z|").toString("base64url")
      )
    ).toBeNull()
    expect(decodeKeysetCursor("definitely-not-a-cursor")).toBeNull()
  })
})
