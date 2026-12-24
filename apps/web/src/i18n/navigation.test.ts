import { describe, expect, it } from "vitest"

import i18n from "./i18n"

/**
 * The navigation bundle is registered in this app as the `workspace` namespace
 * (`apps/web/src/i18n/resources.ts`), and the app translates with `i18next-icu`, which
 * reads `{mode}`. A doubled brace is printed to the user literally (#1114).
 */
const NS = "workspace"
const modeLabel = "Inventory"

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

describe("workspace locale ICU messages", () => {
  it.each(["en", "ar"])(
    "has no double-brace placeholders left in the %s bundle",
    async (lng) => {
      await i18n.changeLanguage(lng)
      const bundle = i18n.getResourceBundle(lng, NS)
      const leftovers: string[] = []
      walkStrings(bundle, "", leftovers)
      expect(leftovers).toEqual([])
    }
  )

  it.each(["en", "ar"])(
    "renders the fallback message with the mode name in %s",
    async (lng) => {
      await i18n.changeLanguage(lng)
      const rendered = i18n.t("fallback", { ns: NS, mode: modeLabel })
      expect(rendered).not.toBe("fallback")
      expect(rendered).toContain(modeLabel)
      expect(rendered).not.toContain("{")
      expect(rendered).not.toContain("}")
    }
  )
})
