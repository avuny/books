import { describe, expect, it } from "vitest"

/**
 * #1295: every list screen's DataTable wires the stale-refetch banner, so a
 * refetch that fails over rows already on screen says they may be stale
 * instead of leaving them looking current (#1282). Detail views that embed
 * a table, mobile cards and column definitions are not list screens.
 */
const sources = import.meta.glob("../features/**/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

const EXCLUDED = [
  "-mobile-card.tsx",
  "-columns.tsx",
  "/details/",
  "/tree/",
  // Wrapper that forwards the prop from stock-movement-list.
  "stock-movement-table.tsx",
]

describe("stale-refetch banner wiring (#1295)", () => {
  it("wires staleErrorState on every list DataTable", () => {
    const unwired: string[] = []
    for (const [path, source] of Object.entries(sources)) {
      if (EXCLUDED.some((part) => path.includes(part))) continue
      const tables = source.match(/<DataTable\s/g)?.length ?? 0
      if (tables === 0) continue
      const wired = source.match(/staleErrorState=\{/g)?.length ?? 0
      if (wired < tables) unwired.push(`${path}: ${wired}/${tables}`)
    }
    expect(unwired).toEqual([])
  })
})
