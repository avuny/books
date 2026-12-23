import { describe, expect, it } from "vitest"

// The sources come in as text through Vite's `?raw`, the way mode-switcher-view.test.tsx reads its
// component: the defect in #1262 was an argument that a call site did not pass, which a rendering
// test would only catch if the runtime locale differed from the interface language - and the
// capture harness sets the browser locale to the interface language, so it cannot catch it either.
// The shape of the call sites is what a unit test can check.
import hookSource from "./use-inventory-adjustment-labels.ts?raw"
import stockMovementSource from "./stock-movement-label.ts?raw"
import columnsSource from "../list/inventory-adjustment-columns.tsx?raw"
import mobileCardSource from "../list/inventory-adjustment-mobile-card.tsx?raw"
import detailsSource from "../details/inventory-adjustment-details-view.tsx?raw"

/** Every `formatDateOnly(`/`formatDateTime(` call with no second argument, ignoring imports. */
function bareFormatterCalls(source: string, name: string): string[] {
  const pattern = new RegExp(`${name}\\(([^),]*)\\)`, "g")
  return Array.from(source.matchAll(pattern))
    .map((match) => match[0])
    .filter((call) => !call.includes(","))
}

describe("inventory adjustment dates follow the interface language (#1262)", () => {
  it("binds the interface language in the hook rather than leaving the runtime default", () => {
    // The fix: the hook's formatters take the locale from i18n, not from the browser.
    expect(hookSource).toContain("i18n.language")
    expect(hookSource).toMatch(
      /formatDateOnly\(\s*value,\s*i18n\.language\s*\)/
    )
    expect(hookSource).toMatch(
      /formatDateTimeWithLocale\(\s*value,\s*i18n\.language\s*\)/
    )
  })

  it("leaves no call site on the runtime default", () => {
    for (const [file, source] of [
      ["list/inventory-adjustment-columns.tsx", columnsSource],
      ["list/inventory-adjustment-mobile-card.tsx", mobileCardSource],
      ["details/inventory-adjustment-details-view.tsx", detailsSource],
      ["lib/stock-movement-label.ts", stockMovementSource],
    ] as const) {
      // `formatDate`/`formatDateTime` from the hook are already bound to the interface language;
      // what must never appear is the raw helper without its locale.
      expect(bareFormatterCalls(source, "formatDateOnly"), file).toEqual([])
      expect(
        bareFormatterCalls(source, "formatDateTimeWithLocale"),
        file
      ).toEqual([])
    }
  })

  it("leaves no toLocaleString without a locale, which is the same defect spelled differently", () => {
    expect(detailsSource).not.toMatch(/\.toLocaleString\(\s*\)/)
  })
})
