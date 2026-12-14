import { existsSync, readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Migration journal invariant.
 *
 * drizzle-orm's migrator reads only the NEWEST `created_at` in drizzle.__drizzle_migrations and runs every
 * journal entry whose `when` is greater. A journal entry whose `when` is lower than an earlier entry is
 * therefore silently skipped on any database that already ran the earlier one, and the table it creates
 * is missing there. Two entries went backwards before this test existed. Both are already applied (or
 * knowingly skipped) in real databases, and changing their `when` would make the migrator run them a
 * second time on a database whose newest row is below the new value, so they are frozen here by tag.
 * Every other entry must be strictly greater than everything before it.
 */
const DRIZZLE_DIR = resolve(__dirname, "../../db/drizzle")

interface Entry {
  idx: number
  tag: string
  when: number
}

const journal = JSON.parse(readFileSync(resolve(DRIZZLE_DIR, "meta/_journal.json"), "utf8")) as {
  entries: Entry[]
}

// Frozen exceptions: tag -> the exact `when` it already carries in every database that has seen it.
const GRANDFATHERED: Record<string, number> = {
  "0036_platform_audit_truncate_guard": 1795815858060,
  "0054_crm_leads": 1795972070920,
}

describe("migration journal", () => {
  it("has sequential idx values and matching tag prefixes", () => {
    journal.entries.forEach((entry, position) => {
      expect(entry.idx, `entry at position ${position}`).toBe(position)
      expect(entry.tag.startsWith(String(position).padStart(4, "0") + "_"), entry.tag).toBe(true)
    })
  })

  it("has a SQL file for every entry and no SQL file without an entry", () => {
    for (const entry of journal.entries) {
      expect(existsSync(resolve(DRIZZLE_DIR, `${entry.tag}.sql`)), `${entry.tag}.sql`).toBe(true)
    }
    const tags = new Set(journal.entries.map((e) => e.tag))
    const orphans = readdirSync(DRIZZLE_DIR).filter((f) => f.endsWith(".sql") && !tags.has(f.slice(0, -4)))
    expect(orphans, "SQL files that the journal does not list are never run").toEqual([])
  })

  it("never lets a new entry's `when` go backwards relative to the sequence", () => {
    let highest = 0
    const inversions: string[] = []
    for (const entry of journal.entries) {
      if (entry.when <= highest && !(entry.tag in GRANDFATHERED)) {
        inversions.push(`${entry.tag} (${entry.when}) is not above the newest earlier entry (${highest})`)
      }
      highest = Math.max(highest, entry.when)
    }
    expect(inversions, inversions.join("\n")).toEqual([])
  })

  it("keeps the frozen exceptions exactly as they are", () => {
    for (const [tag, when] of Object.entries(GRANDFATHERED)) {
      const entry = journal.entries.find((e) => e.tag === tag)
      expect(entry, `${tag} must stay in the journal`).toBeDefined()
      expect(entry?.when, `${tag} when is frozen, see the comment at the top of this file`).toBe(when)
    }
  })

  it("does not grandfather an entry that is no longer out of order", () => {
    let highest = 0
    const stillInverted = new Set<string>()
    for (const entry of journal.entries) {
      if (entry.when <= highest) stillInverted.add(entry.tag)
      highest = Math.max(highest, entry.when)
    }
    for (const tag of Object.keys(GRANDFATHERED)) expect(stillInverted.has(tag), tag).toBe(true)
  })
})
