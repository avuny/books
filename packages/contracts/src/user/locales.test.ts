import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }

function getLeafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  const paths: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      paths.push(...getLeafPaths(value as Record<string, unknown>, fullPath))
    } else {
      paths.push(fullPath)
    }
  }
  return paths
}

describe("user locales", () => {
  it("en.json and ar.json have identical keys", () => {
    const enKeys = getLeafPaths(en).sort()
    const arKeys = getLeafPaths(ar).sort()
    expect(enKeys).toEqual(arKeys)
  })

  it("notifications.unavailable exists in both locales (mobile empty state)", () => {
    const notifications = (
      en as unknown as { notifications?: { unavailable?: unknown } }
    ).notifications
    const notificationsAr = (
      ar as unknown as { notifications?: { unavailable?: unknown } }
    ).notifications
    expect(typeof notifications?.unavailable).toBe("string")
    expect(typeof notificationsAr?.unavailable).toBe("string")
  })
})
