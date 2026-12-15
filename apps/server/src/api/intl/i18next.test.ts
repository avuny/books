import { readdirSync, statSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { beforeAll, describe, expect, it } from "vitest"

import { installRequestLanguage, resources, trans } from "./i18next.js"

const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), "locales")

beforeAll(() => installRequestLanguage())

describe("server i18n namespaces (#1342)", () => {
  it("registers every locale directory on disk, in both languages", () => {
    const onDisk = readdirSync(localesDir)
      .filter((entry) => statSync(resolve(localesDir, entry)).isDirectory())
      .sort()
    for (const ns of onDisk) {
      expect(resources.en, `en resources missing namespace ${ns}`).toHaveProperty(ns)
      expect(resources.ar, `ar resources missing namespace ${ns}`).toHaveProperty(ns)
    }
  })

  it("translates onboarding, recruitment and performance refusals instead of returning the key", () => {
    const en = trans({ lang: "en" })
    const ar = trans({ lang: "ar" })
    for (const key of [
      "onboarding:errors.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE",
      "onboarding:errors.HR_FINAL_SETTLEMENT_FORBIDDEN",
      "recruitment:errors.HR_APPLICANT_DUPLICATE",
      "performance:errors.HR_REVIEW_INVALID_STATE",
      "performance:errors.HR_REVIEW_WEIGHTS_INCOMPLETE",
    ]) {
      expect(en(key), key).not.toContain("errors.")
      expect(ar(key), key).not.toContain("errors.")
      expect(ar(key), key).not.toBe(en(key))
    }
  })

  it("resolves the shared permission denial asked of a module namespace", () => {
    // Module routes pass moduleName "onboarding" (etc.) with the shared
    // ROLE_PERMISSION_DENIED code in their error map, so the lookup is
    // onboarding:errors.ROLE_PERMISSION_DENIED — a key only the role
    // namespace carries. The user must still get the sentence, not the key.
    expect(trans({ lang: "en" })("onboarding:errors.ROLE_PERMISSION_DENIED")).toBe(
      "You do not have permission to perform this action."
    )
    expect(trans({ lang: "ar" })("performance:errors.ROLE_PERMISSION_DENIED")).toBe(
      "ليست لديك صلاحية لتنفيذ هذا الإجراء."
    )
  })

  it("renders the key for a missing label so the gap is visible", () => {
    // A label, a heading or a button with no translation must stay loud. An empty
    // string would look like a layout gap with nothing to trace.
    expect(trans({ lang: "en" })("onboarding:labels.NO_SUCH_LABEL")).toBe(
      "onboarding:labels.NO_SUCH_LABEL"
    )
    expect(trans({ lang: "ar" })("training:titles.NO_SUCH_TITLE")).toBe(
      "training:titles.NO_SUCH_TITLE"
    )
  })

  it("never hands back a raw key for a missing translation", () => {
    // Empty lets handleResult fall back to the error map's responseMessage
    // instead of printing errors.<CODE> to the user.
    expect(trans({ lang: "en" })("onboarding:errors.NO_SUCH_CODE")).toBe("")
  })
})
