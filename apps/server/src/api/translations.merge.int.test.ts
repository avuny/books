import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "drizzle-orm"
import { countries, mergeTranslationPatch } from "@avuny/db"
import {
  planTranslationMerge,
  resolveTranslation,
  validateTranslationWrite,
} from "@avuny/contracts"
import { db } from "./db.js"

/**
 * The atomic-merge primitive against a real database (#1946 Phase 0).
 *
 * The unit tests prove the resolver and the validation rules without a database;
 * this file proves the claim those rules rest on: two writes to different locales
 * of the same row both survive, because the merge happens inside one statement
 * instead of a read-modify-write in application code.
 *
 * Rows use the ISO "user-assigned" X* range so they cannot collide with the
 * reference data the test database seeds.
 */
const CODES = ["XT", "XU", "XV"]

beforeAll(async () => {
  await db
    .insert(countries)
    .values(CODES.map((code) => ({ code, name: `Testland ${code}` })))
    .onConflictDoNothing()
  await db.update(countries).set({ translations: {} }).where(inArray(countries.code, CODES))
})

afterAll(async () => {
  await db.delete(countries).where(inArray(countries.code, CODES))
})

const translationsOf = async (code: string) => {
  const [row] = await db
    .select({ translations: countries.translations })
    .from(countries)
    .where(eq(countries.code, code))
  return row?.translations
}

describe("mergeTranslationPatch", () => {
  it("keeps both locales when two patches to the same row run at once", async () => {
    await Promise.all([
      db
        .update(countries)
        .set({ translations: mergeTranslationPatch(countries.translations, { ar: "أرض" }) })
        .where(eq(countries.code, "XT")),
      db
        .update(countries)
        .set({ translations: mergeTranslationPatch(countries.translations, { "ar-eg": "أرض مصر" }) })
        .where(eq(countries.code, "XT")),
    ])

    expect(await translationsOf("XT")).toEqual({ ar: "أرض", "ar-eg": "أرض مصر" })
  })

  it("resolves a region variant to its own entry, then to the language, then to the base", async () => {
    const stored = await translationsOf("XT")

    expect(resolveTranslation(stored, "ar-EG", "Testland XT")).toBe("أرض مصر")
    expect(resolveTranslation({ ar: "أرض" }, "ar-EG", "Testland XT")).toBe("أرض")
    expect(resolveTranslation(stored, "fr", "Testland XT")).toBe("Testland XT")
  })

  it("writes a validated map through the plan without disturbing other locales", async () => {
    const validated = validateTranslationWrite({ ar: "أرض أولى" }, { enabledLocales: ["en", "ar"] })
    expect(validated.ok).toBe(true)
    if (!validated.ok) return

    const plan = planTranslationMerge(validated)
    await db
      .update(countries)
      .set({ translations: mergeTranslationPatch(countries.translations, plan.patch) })
      .where(eq(countries.code, "XU"))

    expect(await translationsOf("XU")).toEqual({ ar: "أرض أولى" })
  })

  it("leaves the stored map untouched when the write is refused", async () => {
    const refused = validateTranslationWrite({ fr: "Terre" }, { enabledLocales: ["en", "ar"] })
    expect(refused.ok).toBe(false)
    if (refused.ok) return

    expect(await translationsOf("XV")).toEqual({})
  })

  it("refuses an empty patch instead of issuing a no-op merge", () => {
    expect(() => mergeTranslationPatch(countries.translations, {})).toThrow(/at least one locale/)
  })
})
