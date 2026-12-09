import { describe, expect, it } from "vitest"
import i18n from "./i18n"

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
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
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
      i18n.t("features.blocker.FEATURE_IN_USE", { ns: "organization", count: 1 })
    ).toBe("1 record uses it.")
    expect(
      i18n.t("features.blocker.FEATURE_IN_USE", { ns: "organization", count: 4 })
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
