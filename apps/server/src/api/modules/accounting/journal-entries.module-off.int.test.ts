import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

// Route int tests run with API_MODULE_GATE=off (test-support/env.ts); the gate is the subject
// here, so preset it on before the app imports and the config cache freezes. The accounts
// refusal below (403 MODULE_NOT_ENABLED) proves the gate really ran. The preset is removed in
// afterAll: env.ts keeps an existing preset, so leaving it set would run every later file in
// this worker with the gate on.
vi.hoisted(() => {
  process.env.API_MODULE_GATE = "on"
})
import {
  EntitlementErrorCode,
  RoleErrorCode,
  parsePermissionKey,
  type AccountMappingListResponse,
  type JournalEntryDto,
  type JournalEntryOffsetListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import { eq } from "drizzle-orm"
import {
  accounts,
  journalEntryLines,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"
import { journalLineViewSelect } from "./accounting.repository.js"
import { config } from "../../config.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  disableAccounting,
  enableAccountingForPosting,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1151 on a real database, through the real app: manual journals keep posting while the
 * accounting module is off (the switch gates screens only), so the two journal reads stay
 * reachable with the module off. A `read:accounting` holder reads the posted journal back,
 * a non-holder is refused with ROLE_PERMISSION_DENIED (never an empty list), and every
 * mutating journal route plus the other accounting reads stay gated. Posting is unchanged.
 */
describe(
  "journal reads with the accounting module off (#1151, integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      expect(config.API_MODULE_GATE).toBe("on")
      t = await createTestApp()
      db = (await import("../../db.js")).db
    })

    afterAll(() => {
      delete process.env.API_MODULE_GATE
    })

    /** A signed-in managed member whose only permissions are the given statements. */
    const member = async (orgId: string, keys: PermissionKey[]) => {
      const user = await createUser(t.app)
      const [m] = await db
        .insert(organizationUsers)
        .values({
          orgId,
          userId: user.id,
          type: "managed",
          username: `m${uniqueId()}`,
        })
        .returning()
      const [role] = await db
        .insert(roles)
        .values({ orgId, name: `Test ${uniqueId()}` })
        .returning()
      if (keys.length) {
        await db.insert(rolePermissions).values(
          keys.map((key) => ({
            roleId: role!.id,
            effect: "allow" as const,
            ...parsePermissionKey(key),
          })) as never
        )
      }
      await db
        .insert(organizationUserRoles)
        .values({ orgId, orgUserId: m!.id, roleId: role!.id })
      return user
    }

    it("holder reads the posted journal with accounting off; non-holder and mutations stay refused", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      await enableAccountingForPosting(org.id)

      const maps = expectOk(
        await owner.api.get<AccountMappingListResponse>(
          `/accounting/organizations/${org.id}/account-mappings`
        ),
        200
      )
      const account = (key: string) => {
        const m = maps.items.find((i) => i.key === key)
        expect(m, `mapping ${key}`).toBeTruthy()
        return m!.accountId
      }
      const lines = [
        { accountId: account("CASH"), debit: "42000" },
        { accountId: account("SALES_REVENUE"), credit: "42000" },
      ]
      const created = expectOk(
        await owner.api.post<JournalEntryDto>(
          `/accounting/organizations/${org.id}/journal-entries`,
          {
            json: {
              date: "2026-12-10",
              description: "module-off read test",
              lines,
            },
          }
        ),
        201
      )
      const posted = expectOk(
        await owner.api.post<JournalEntryDto>(
          `/accounting/organizations/${org.id}/journal-entries/${created.id}/post`,
          { json: {} }
        ),
        200
      )
      expect(posted.status).toBe("POSTED")

      // A second posted entry, reversed while accounting is on: the module-off read must
      // still link the original to its reversal.
      const second = expectOk(
        await owner.api.post<JournalEntryDto>(
          `/accounting/organizations/${org.id}/journal-entries`,
          {
            json: { date: "2026-12-10", description: "to be reversed", lines },
          }
        ),
        201
      )
      expectOk(
        await owner.api.post(
          `/accounting/organizations/${org.id}/journal-entries/${second.id}/post`,
          { json: {} }
        ),
        200
      )
      const reversal = expectOk(
        await owner.api.post<JournalEntryDto>(
          `/accounting/organizations/${org.id}/journal-entries/${second.id}/reverse`,
          { json: { date: "2026-12-11" } }
        ),
        201
      )

      await disableAccounting(org.id)
      const base = `/accounting/organizations/${org.id}/journal-entries`
      const detail = `${base}/${created.id}`

      // The holder of read:accounting (not the owner) reads it back, module off.
      const holder = await member(org.id, ["read:accounting"])
      const list = expectOk(
        await holder.api.get<JournalEntryOffsetListResponse>(base),
        200
      )
      const listed = list.items.find((i) => i.id === created.id)
      expect(listed, "posted journal in the module-off list").toBeTruthy()
      expect(listed!.status).toBe("POSTED")
      expect(listed!.totalDebit).toBe("42000")
      expect(listed!.totalCredit).toBe("42000")

      const read = expectOk(await holder.api.get<JournalEntryDto>(detail), 200)
      expect(read.id).toBe(created.id)
      expect(read.lines).toHaveLength(2)
      expect(read.lines.reduce((sum, l) => sum + BigInt(l.debit), 0n)).toBe(
        42000n
      )
      // Lines name their accounts (#1151): the accounts endpoints are gated in this state,
      // so the code and name travel with the line, matching the chart's mapping rows.
      const mappingOf = (key: string) => maps.items.find((i) => i.key === key)!
      expect(read.lines.map((l) => l.accountName).sort()).toEqual(
        [
          mappingOf("CASH").accountName,
          mappingOf("SALES_REVENUE").accountName,
        ].sort()
      )
      expect(read.lines.map((l) => l.accountCode).sort()).toEqual(
        [
          mappingOf("CASH").accountCode,
          mappingOf("SALES_REVENUE").accountCode,
        ].sort()
      )
      // The joined select carries explicit output names for the account columns (#1051).
      const { sql: lineSql } = db
        .select(journalLineViewSelect)
        .from(journalEntryLines)
        .innerJoin(accounts, eq(accounts.id, journalEntryLines.accountId))
        .toSQL()
      expect(lineSql).toContain('"account_code"')
      expect(lineSql).toContain('"account_name"')

      // The owner reads it too.
      expectOk(await owner.api.get<JournalEntryDto>(detail), 200)

      // The reversed original links to its reversal, and the account filter finds the
      // entries with a line on that account (both correlated subqueries, #1151).
      const reversed = expectOk(
        await holder.api.get<JournalEntryDto>(`${base}/${second.id}`),
        200
      )
      expect(reversed.status).toBe("REVERSED")
      expect(reversed.reversedById).toBe(reversal.id)
      const byAccount = expectOk(
        await holder.api.get<JournalEntryOffsetListResponse>(base, {
          query: { accountId: account("CASH") },
        }),
        200
      )
      expect(byAccount.items.map((i) => i.id).sort()).toEqual(
        [created.id, second.id, reversal.id].sort()
      )

      // A member without read:accounting is refused — a refusal, never an empty list.
      const nonHolder = await member(org.id, [])
      expectFailure(
        await nonHolder.api.get(base),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
      expectFailure(
        await nonHolder.api.get(detail),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )

      // Anonymous callers still meet auth, not the exemption.
      expectFailure(await t.anonymous.get(base), 401)

      // Every mutating journal route stays gated with accounting off.
      const draft = { date: "2026-12-11", description: "must not land", lines }
      expectFailure(
        await owner.api.post(base, { json: draft }),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )
      expectFailure(
        await owner.api.patch(detail, {
          json: { description: "must not land" },
        }),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )
      expectFailure(
        await owner.api.delete(detail),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )
      expectFailure(
        await owner.api.post(`${detail}/post`, { json: {} }),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )
      expectFailure(
        await owner.api.post(`${detail}/reverse`, {
          json: { date: "2026-12-11" },
        }),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )

      // Other accounting reads stay gated: the exemption is the two journal reads only.
      expectFailure(
        await owner.api.get(`/accounting/organizations/${org.id}/accounts`),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )
      expectFailure(
        await owner.api.get(
          `/accounting/organizations/${org.id}/reports/trial-balance`,
          {
            query: { asOf: "2026-12-31" },
          }
        ),
        403,
        EntitlementErrorCode.MODULE_NOT_ENABLED
      )

      // The refused writes changed nothing.
      const after = expectOk(await holder.api.get<JournalEntryDto>(detail), 200)
      expect(after.status).toBe("POSTED")
      expect(after.description).toBe("module-off read test")
      expect(after.reversedById).toBeNull()
    })
  }
)
