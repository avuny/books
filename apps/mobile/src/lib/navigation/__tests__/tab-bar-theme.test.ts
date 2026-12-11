import { describe, expect, it } from "vitest"
import { resolveTabBarTheme } from "../tab-bar-theme"

/**
 * Regression test for #1280: in dark mode the active tab was
 * invisible because only the tints followed the Uniwind theme while
 * the tab bar kept react-navigation's default white background —
 * near-white active tint (#fafafa) on a white bar. The bar
 * background and border must resolve from the same tokens.
 * Token values below are the global.css light/dark declarations.
 */
describe("resolveTabBarTheme", () => {
  it("dark tokens give a dark bar under the near-white active tint", () => {
    expect(
      resolveTabBarTheme({
        primary: "#fafafa",
        mutedForeground: "#a1a1aa",
        background: "#09090b",
        border: "#27272a",
      })
    ).toEqual({
      activeTint: "#fafafa",
      inactiveTint: "#a1a1aa",
      backgroundColor: "#09090b",
      borderTopColor: "#27272a",
    })
  })

  it("light tokens keep the white bar and dark active tint", () => {
    expect(
      resolveTabBarTheme({
        primary: "#18181b",
        mutedForeground: "#71717a",
        background: "#ffffff",
        border: "#e4e4e7",
      })
    ).toEqual({
      activeTint: "#18181b",
      inactiveTint: "#71717a",
      backgroundColor: "#ffffff",
      borderTopColor: "#e4e4e7",
    })
  })

  it("unresolved tokens fall back to the navigator default", () => {
    expect(
      resolveTabBarTheme({
        primary: undefined,
        mutedForeground: undefined,
        background: undefined,
        border: undefined,
      })
    ).toEqual({
      activeTint: undefined,
      inactiveTint: undefined,
      backgroundColor: undefined,
      borderTopColor: undefined,
    })
  })

  it("non-string token values fall back instead of crashing", () => {
    expect(
      resolveTabBarTheme({
        primary: 16,
        mutedForeground: "#71717a",
        background: 0,
        border: "#e4e4e7",
      })
    ).toEqual({
      activeTint: undefined,
      inactiveTint: "#71717a",
      backgroundColor: undefined,
      borderTopColor: "#e4e4e7",
    })
  })
})
