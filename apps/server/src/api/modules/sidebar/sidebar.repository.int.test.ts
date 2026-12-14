import { describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { sidebarHeadings, sidebarOptions } from "@avuny/db"
import { db } from "../../db.js"
import { createSidebarRepository } from "./sidebar.repository.js"
import { seedSidebar } from "./sidebar.seed.js"

/**
 * #1051: the catalog select read `id`, `name` and `icon` from both tables. The result set had two
 * columns of each name, the driver kept the last, and every `heading*` field came back holding the
 * option's value - so the service, which groups by `headingId`, produced one section per option and
 * the sidebar repeated every heading. A unit test with a fake repository cannot see this: the fake
 * returns whatever shape the test hands it. This one reads through the real join.
 */
describe("sidebar repository against the database", () => {
  it("gives every option its heading's id and name, not its own", async () => {
    await seedSidebar({ db })

    const [heading] = await db
      .select()
      .from(sidebarHeadings)
      .where(eq(sidebarHeadings.name, "users"))
      .limit(1)
    expect(heading).toBeDefined()

    const options = await db
      .select()
      .from(sidebarOptions)
      .where(eq(sidebarOptions.sidebarHeadingId, heading!.id))
    // The defect needs a heading with more than one option to be visible at all.
    expect(options.length).toBeGreaterThan(1)

    const rows = await createSidebarRepository({ db }).listActiveCatalog()
    const mine = rows.filter((row) => row.headingId === heading!.id)

    expect(mine).toHaveLength(options.length)
    expect(mine.map((row) => row.optionName).sort()).toEqual(
      options.map((option) => option.name).sort()
    )
    expect(mine.every((row) => row.headingName === "users")).toBe(true)
    expect(mine.every((row) => row.headingId !== row.optionId)).toBe(true)
  })
})
