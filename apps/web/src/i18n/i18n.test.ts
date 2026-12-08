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
