import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { envSchema } from "./config.js"

/**
 * The Worker-bindings preflight (#1566) compares the DEPLOYED Worker's binding names against
 * `apps/server/required-bindings.json`. That list is only worth having if it is the same set the code
 * cannot start without, so this derives the set from the env schema itself and fails when the two
 * drift: add a required variable to `envSchema` and this test asks for it in the list.
 */
const listPath = new URL("../../required-bindings.json", import.meta.url)
const listed = (JSON.parse(readFileSync(listPath, "utf8")) as { required: string[] }).required

const shape = (envSchema as unknown as { shape: Record<string, { safeParse: (value: unknown) => { success: boolean } }> })
  .shape

/** Names the schema refuses to parse without a value: no default and not optional. */
const requiredBySchema = Object.entries(shape)
  .filter(([, field]) => !field.safeParse(undefined).success)
  .map(([name]) => name)

describe("apps/server/required-bindings.json", () => {
  it("is exactly the environment the server cannot start without in production", () => {
    // POS_PIN_PEPPER is optional in the shape and required in production by assertProductionSecrets
    // (#708), so it belongs in the list even though the schema parses without it.
    expect([...listed].sort()).toEqual([...requiredBySchema, "POS_PIN_PEPPER"].sort())
  })

  it("lists names only, with no duplicates and no blank entries", () => {
    expect(new Set(listed).size).toBe(listed.length)
    expect(listed.every((name) => /^[A-Z][A-Z0-9_]*$/.test(name))).toBe(true)
  })
})
