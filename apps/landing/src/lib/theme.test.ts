import { describe, expect, it } from "vitest"

import {
  buildDesignCss,
  DEFAULT_DESIGN_SETTINGS,
  DEFAULT_LIGHT_PALETTE,
  resolveSectionStyle,
  sanitizeHexColor,
} from "./theme"

describe("theme design-token resolver", () => {
  it("sanitizes valid hex colors and rejects unsafe values", () => {
    expect(sanitizeHexColor("#2563eb", "#000000")).toBe("#2563eb")
    expect(sanitizeHexColor("#fff", "#000000")).toBe("#fff")
    expect(sanitizeHexColor("red; background: url(evil)", "#000000")).toBe("#000000")
    expect(sanitizeHexColor(undefined, "#111111")).toBe("#111111")
  })

  it("builds CSS variables for light and dark palettes", () => {
    const css = buildDesignCss({
      ...DEFAULT_DESIGN_SETTINGS,
      lightPalette: { ...DEFAULT_LIGHT_PALETTE, accent: "#1d4ed8" },
    })
    expect(css).toContain("--avuny-accent: #1d4ed8;")
    expect(css).toContain(".dark {")
    expect(css).toContain("--avuny-max-width: 1280px;")
  })

  it("resolves section overrides safely", () => {
    const style = resolveSectionStyle(
      {
        paddingY: "spacious",
        backgroundVariant: "surface",
        containerWidth: "narrow",
        textAlign: "center",
        cardStyle: "elevated",
        animation: "none",
      },
      DEFAULT_DESIGN_SETTINGS,
    )
    expect(style.wrapperClass).toContain("py-20")
    expect(style.wrapperClass).toContain("bg-[var(--avuny-surface)]")
    expect(style.containerClass).toContain("max-w-4xl")
    expect(style.alignClass).toBe("text-center")
    expect(style.cardClass).toContain("shadow-lg")
    expect(style.animation).toBe("none")
  })
})
