import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

import { resources } from "../../i18n/resources"

/**
 * #1888: after a refused charge the register said "read the reason above" and drew no reason. These render
 * the panel that sits under the total, in each state it can be in, and read the HTML a cashier would see.
 */
function translate(key: string, options?: Record<string, unknown>): string {
  let node: unknown = resources.en["pos-sale"]
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return key
    node = (node as Record<string, unknown>)[part]
  }
  const text = typeof node === "string" ? node : key
  return options
    ? text.replace(/\{(\w+)\}/g, (_, name: string) =>
        String(options[name] ?? `{${name}}`)
      )
    : text
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: translate,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

import { ChargeFailure } from "./charge-failure"

const t = translate

describe("charge failure panel", () => {
  it("names the missing permission after a compensated refusal (#1888)", () => {
    const html = renderToString(
      <ChargeFailure
        error={t("errors.ROLE_PERMISSION_DENIED")}
        missingPermission="confirm:sales-order"
        terminal
        retry={false}
      />
    )
    expect(html).toContain(
      t("ui.permissionDenied").replace("{permission}", "confirm:sales-order")
    )
    expect(html).toContain(t("ui.terminalHint"))
    // The named permission is the reason: the generic "you do not have permission" line is not drawn under it.
    expect(html).not.toContain(t("errors.ROLE_PERMISSION_DENIED"))
    // The old copy pointed at a reason that was not there; nothing above it may be promised again.
    expect(html).not.toMatch(/reason above/i)
  })

  it("draws no permission line when the refusal named none, and still says the sale was reversed", () => {
    const html = renderToString(
      <ChargeFailure
        error={t("errors.POS_SALE_COMPENSATED")}
        missingPermission={null}
        terminal
        retry={false}
      />
    )
    expect(html).toContain(t("ui.terminalHint"))
    expect(html).not.toContain("permission")
  })

  it("keeps the resume hint for a failure whose outcome is unknown", () => {
    const html = renderToString(
      <ChargeFailure
        error={t("ui.outcomeUnknown")}
        missingPermission={null}
        terminal={false}
        retry
      />
    )
    expect(html).toContain(t("ui.retryHint"))
    expect(html).not.toContain(t("ui.terminalHint"))
  })

  it("draws nothing before a charge has failed", () => {
    expect(
      renderToString(
        <ChargeFailure
          error={null}
          missingPermission={null}
          terminal={false}
          retry={false}
        />
      )
    ).toBe("")
  })
})
