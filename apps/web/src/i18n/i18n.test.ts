import { describe, expect, it } from "vitest"
import { locales } from "@avuny/i18n"

import i18n from "./i18n"
import { resources } from "./resources"

describe("i18n", () => {
  it("translates nested keys in default namespace properly", async () => {
    await i18n.changeLanguage("en")
    expect(i18n.t("msgs.confirmDeleteDescription")).toBe(
      "This action cannot be undone. This will permanently delete this item."
    )
  })

  it("translates in arabic", async () => {
    await i18n.changeLanguage("ar")
    expect(i18n.t("msgs.confirmDeleteDescription")).toBe(
      "لا يمكن التراجع عن هذا الإجراء. سيتم حذف هذا العنصر نهائيًا."
    )
  })

  it("renders the module in-use heading with a real apostrophe and no placeholder", async () => {
    await i18n.changeLanguage("en")
    expect(i18n.t("modules.inUseHeading", { ns: "organization" })).toBe(
      "This module can't be switched off yet."
    )
    await i18n.changeLanguage("ar")
    expect(i18n.t("modules.inUseHeading", { ns: "organization" })).toBe(
      "لا يمكن إيقاف هذه الوحدة بعد."
    )
  })

  it("translates auth keys in user namespace", async () => {
    await i18n.changeLanguage("en")
    expect(i18n.t("auth.signIn.title", { ns: "user" })).toBe("Welcome back")
    expect(i18n.t("auth.signIn.description", { ns: "user" })).toBe(
      "Sign in with your email."
    )
  })
})

const organizationMessages = [
  "billing.cancelConfirm",
  "billing.endsOn",
  "billing.banner.pastDueUntil",
  "billing.banner.trialEnds",
  "billing.banner.canceling",
  "billing.renews",
  "billing.payWith",
  "billing.transferRejected",
  "features.blocker.FEATURE_LOCKED_IN_USE",
] as const

const messageParams = {
  date: "31 December 2026",
  name: "Paymob",
  reason: "The transfer slip could not be read.",
}

function walkStrings(node: unknown, path: string, out: string[]): void {
  if (typeof node === "string") {
    // Only a doubled opening brace is a defect: an ICU plural message legitimately
    // closes with "}}" (one brace for the option, one for the message itself).
    if (node.includes("{{")) out.push(path)
    return
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(
      node as Record<string, unknown>
    )) {
      walkStrings(value, path ? `${path}.${key}` : key, out)
    }
  }
}

describe("organization locale ICU messages", () => {
  it.each(["en", "ar"])(
    "has no double-brace placeholders left in the %s bundle",
    async (lng) => {
      await i18n.changeLanguage(lng)
      const bundle = i18n.getResourceBundle(lng, "organization")
      const leftovers: string[] = []
      walkStrings(bundle, "", leftovers)
      expect(leftovers).toEqual([])
    }
  )

  it.each(["en", "ar"])(
    "renders every converted message in %s without leaving braces",
    async (lng) => {
      await i18n.changeLanguage(lng)
      for (const key of organizationMessages) {
        const rendered = i18n.t(key, { ns: "organization", ...messageParams })
        expect(rendered, key).not.toBe(key)
        expect(rendered, key).not.toContain("{")
        expect(rendered, key).not.toContain("}")
      }
    }
  )

  it("pluralises the in-use and draft blockers in english", async () => {
    await i18n.changeLanguage("en")
    expect(
      i18n.t("features.blocker.FEATURE_IN_USE", {
        ns: "organization",
        count: 1,
      })
    ).toBe("1 record uses it.")
    expect(
      i18n.t("features.blocker.FEATURE_IN_USE", {
        ns: "organization",
        count: 4,
      })
    ).toBe("4 records use it.")
    expect(
      i18n.t("features.blocker.FEATURE_HAS_DRAFTS", {
        ns: "organization",
        count: 1,
      })
    ).toBe("1 draft document depends on it. Post or delete it first.")
    expect(
      i18n.t("features.blocker.FEATURE_HAS_DRAFTS", {
        ns: "organization",
        count: 3,
      })
    ).toBe("3 draft documents depend on it. Post or delete them first.")
  })

  it("picks the arabic plural form for each count", async () => {
    await i18n.changeLanguage("ar")
    const inUse = (count: number) =>
      i18n.t("features.blocker.FEATURE_IN_USE", { ns: "organization", count })
    expect(inUse(0)).toBe("لا سجلات تستخدمها.")
    expect(inUse(1)).toBe("سجل واحد يستخدمها.")
    expect(inUse(2)).toBe("سجلان يستخدمانها.")
    expect(inUse(5)).toMatch(/سجلات تستخدمها\.$/)
    expect(inUse(11)).toMatch(/سجلاً تستخدمها\.$/)
  })
})

/* ---------- locale parity (#1176) ---------- */

/** Dotted paths of every leaf string in a namespace bundle. */
function leafKeys(node: unknown, prefix = ""): string[] {
  if (node === null || typeof node !== "object") return prefix ? [prefix] : []
  return Object.entries(node as Record<string, unknown>).flatMap(
    ([key, value]) => leafKeys(value, prefix ? `${prefix}.${key}` : key)
  )
}

type ResourcesShape = Record<string, Record<string, unknown>>

/**
 * Throws naming the locale, namespace and keys when any locale's key set
 * for any namespace differs from the others. Generic over the locales and
 * namespaces present: a locale or namespace added later is checked too, and
 * a missing key fails instead of falling back silently at runtime.
 */
function assertLocaleParity(res: ResourcesShape): void {
  const presentLocales = Object.keys(res)
  const namespaces = [
    ...new Set(presentLocales.flatMap((locale) => Object.keys(res[locale]))),
  ]
  for (const namespace of namespaces) {
    const reference = new Set(leafKeys(res[presentLocales[0]][namespace]))
    for (const locale of presentLocales) {
      const keys = new Set(leafKeys(res[locale][namespace]))
      const missing = [...reference].filter((key) => !keys.has(key))
      const extra = [...keys].filter((key) => !reference.has(key))
      if (missing.length > 0 || extra.length > 0) {
        throw new Error(
          `locale ${locale} namespace ${namespace}: ` +
            [
              missing.length > 0 ? `missing ${missing.join(", ")}` : "",
              extra.length > 0 ? `extra ${extra.join(", ")}` : "",
            ]
              .filter(Boolean)
              .join("; ")
        )
      }
    }
  }
}

describe("locale parity (#1176)", () => {
  it("every namespace carries exactly the same keys in every locale", () => {
    expect(() =>
      assertLocaleParity(resources as unknown as ResourcesShape)
    ).not.toThrow()
  })

  it("fails on a deliberately incomplete locale instead of falling back silently", () => {
    const itemEn = resources.en.item as Record<string, unknown>
    const validationEn = itemEn.validation as Record<string, unknown>
    const restValidation = { ...validationEn }
    delete restValidation.invalidNumber
    const incomplete = {
      ...(resources as unknown as ResourcesShape),
      xx: {
        ...(resources.en as unknown as Record<string, unknown>),
        item: { ...itemEn, validation: restValidation },
      },
    }
    expect(() => assertLocaleParity(incomplete)).toThrow(
      /locale xx namespace item: missing validation\.invalidNumber/
    )
  })

  it("a new locale needs registration: resources carries only the supported locales", () => {
    // Adding a locale is not just a dictionary file: the new locale must be
    // registered here (resources.ts), exported from its module's
    // locales/index.ts, and added to the supported locales in @avuny/i18n
    // (locales, localeLabels and directions) for the language switcher to
    // offer it. The validation keys themselves need no code change — see the
    // new-locale shape test in item-form-schema.test.ts.
    expect(Object.keys(resources).sort()).toEqual([...locales].sort())
    expect(Object.keys(resources.en)).toEqual(expect.arrayContaining(["item"]))
  })
})
