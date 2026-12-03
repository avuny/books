import { and, asc, eq, inArray, isNull, gt, or, lte, sql } from "drizzle-orm"
import {
  taxClasses,
  taxCodes,
  taxGroupMembers,
  taxGroups,
  taxLines,
  taxPartyProfiles,
  taxPolicies,
  taxRates,
  taxRules,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { TaxRepository } from "./tax.types.js"

export function createTaxRepository({ db }: { db: DB }): TaxRepository {
  const ex = (tx?: Tx) => tx ?? db
  return {
    async listCodes(orgId, tx) {
      return ex(tx).select().from(taxCodes).where(eq(taxCodes.orgId, orgId)).orderBy(asc(taxCodes.code))
    },
    async findCodeById(orgId, id, tx) {
      const [row] = await ex(tx).select().from(taxCodes).where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.id, id))).limit(1)
      return row ?? null
    },
    async findCodesByIds(orgId, ids, tx) {
      if (ids.length === 0) return []
      return ex(tx)
        .select()
        .from(taxCodes)
        .where(and(eq(taxCodes.orgId, orgId), inArray(taxCodes.id, [...ids])))
    },
    async lockCode(orgId, id, tx) {
      const [row] = await tx
        .select()
        .from(taxCodes)
        .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.id, id)))
        .limit(1)
        .for("update")
      return row ?? null
    },
    async insertCode(orgId, values, tx) {
      try {
        const [row] = await ex(tx).insert(taxCodes).values({ ...values, orgId }).returning()
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_tax_code_org_code")) return { ok: false, reason: "code_taken" }
        throw err
      }
    },
    async updateCode(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(taxCodes)
        .set(patch)
        .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.id, id)))
        .returning()
      return row ?? null
    },

    async listRates(orgId, taxCodeId, tx) {
      return ex(tx)
        .select()
        .from(taxRates)
        .where(and(eq(taxRates.orgId, orgId), eq(taxRates.taxCodeId, taxCodeId)))
        .orderBy(asc(taxRates.effectiveFrom))
    },
    async findEffectiveRate(orgId, taxCodeId, taxDate, tx) {
      const [row] = await ex(tx)
        .select()
        .from(taxRates)
        .where(
          and(
            eq(taxRates.orgId, orgId),
            eq(taxRates.taxCodeId, taxCodeId),
            lte(taxRates.effectiveFrom, taxDate),
            or(isNull(taxRates.effectiveTo), gt(taxRates.effectiveTo, taxDate))
          )
        )
        .limit(1)
      return row ?? null
    },
    async insertRate(orgId, values, tx) {
      const [row] = await ex(tx).insert(taxRates).values({ ...values, orgId }).returning()
      return row!
    },
    async closeRate(orgId, rateId, effectiveTo, tx) {
      await ex(tx)
        .update(taxRates)
        .set({ effectiveTo })
        .where(and(eq(taxRates.orgId, orgId), eq(taxRates.id, rateId)))
    },

    async findGroup(orgId, id, tx) {
      const [group] = await ex(tx).select().from(taxGroups).where(and(eq(taxGroups.orgId, orgId), eq(taxGroups.id, id))).limit(1)
      if (!group) return null
      const members = await ex(tx)
        .select()
        .from(taxGroupMembers)
        .where(and(eq(taxGroupMembers.orgId, orgId), eq(taxGroupMembers.groupId, id)))
        .orderBy(asc(taxGroupMembers.position))
      return { group, members }
    },
    async insertGroup(orgId, group, members, tx) {
      const run = async (t: Tx | DB) => {
        const [g] = await t.insert(taxGroups).values({ ...group, orgId }).returning()
        const rows = members.length
          ? await t.insert(taxGroupMembers).values(members.map((m) => ({ ...m, orgId, groupId: g!.id }))).returning()
          : []
        return { group: g!, members: rows }
      }
      try {
        const r = tx ? await run(tx) : await db.transaction((t) => run(t))
        return { ok: true, ...r }
      } catch (err) {
        if (isUniqueViolation(err, "ux_tax_group_org_code")) return { ok: false, reason: "code_taken" }
        throw err
      }
    },

    async findClass(orgId, id, tx) {
      const [row] = await ex(tx).select().from(taxClasses).where(and(eq(taxClasses.orgId, orgId), eq(taxClasses.id, id))).limit(1)
      return row ?? null
    },
    async insertClass(orgId, values, tx) {
      try {
        const [row] = await ex(tx).insert(taxClasses).values({ ...values, orgId }).returning()
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_tax_class_org_kind_code")) return { ok: false, reason: "code_taken" }
        throw err
      }
    },

    async listActiveRules(orgId, taxDate, tx) {
      return ex(tx)
        .select()
        .from(taxRules)
        .where(
          and(
            eq(taxRules.orgId, orgId),
            eq(taxRules.isActive, true),
            lte(taxRules.effectiveFrom, taxDate),
            or(isNull(taxRules.effectiveTo), gt(taxRules.effectiveTo, taxDate))
          )
        )
        .orderBy(asc(taxRules.priority))
    },
    async insertRule(orgId, values, tx) {
      try {
        const [row] = await ex(tx).insert(taxRules).values({ ...values, orgId }).returning()
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_tax_rule_org_priority")) return { ok: false, reason: "priority_taken" }
        throw err
      }
    },

    async findPartyProfile(orgId, partyId, tx) {
      const [row] = await ex(tx)
        .select()
        .from(taxPartyProfiles)
        .where(and(eq(taxPartyProfiles.orgId, orgId), eq(taxPartyProfiles.partyId, partyId)))
        .limit(1)
      return row ?? null
    },
    async upsertPartyProfile(orgId, values, tx) {
      const [row] = await ex(tx)
        .insert(taxPartyProfiles)
        .values({ ...values, orgId })
        .onConflictDoUpdate({
          target: [taxPartyProfiles.orgId, taxPartyProfiles.partyId],
          set: { ...values, updatedAt: sql`now()` },
        })
        .returning()
      return row!
    },

    async findPolicy(orgId, tx) {
      const [row] = await ex(tx).select().from(taxPolicies).where(eq(taxPolicies.orgId, orgId)).limit(1)
      return row ?? null
    },
    async upsertPolicy(orgId, roundingMode, tx) {
      const [row] = await ex(tx)
        .insert(taxPolicies)
        .values({ orgId, roundingMode })
        .onConflictDoUpdate({ target: [taxPolicies.orgId], set: { roundingMode, updatedAt: sql`now()` } })
        .returning()
      return row!
    },

    async insertTaxLines(orgId, rows, tx) {
      if (rows.length === 0) return { ok: true }
      try {
        await tx.insert(taxLines).values(rows.map((r) => ({ ...r, orgId })))
        return { ok: true }
      } catch (err) {
        if (isUniqueViolation(err, "ux_tax_line_doc_line_component")) return { ok: false, reason: "snapshot_exists" }
        throw err
      }
    },
    async listTaxLines(orgId, documentType, documentId, tx) {
      return ex(tx)
        .select()
        .from(taxLines)
        .where(and(eq(taxLines.orgId, orgId), eq(taxLines.documentType, documentType), eq(taxLines.documentId, documentId)))
        .orderBy(asc(taxLines.lineId), asc(taxLines.position))
    },

    async deleteCode(orgId, id, tx) {
      const rows = await ex(tx)
        .delete(taxCodes)
        .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.id, id)))
        .returning({ id: taxCodes.id })
      return rows.length > 0
    },

    async listGroups(orgId, tx) {
      return ex(tx).select().from(taxGroups).where(eq(taxGroups.orgId, orgId)).orderBy(asc(taxGroups.code))
    },
    async updateGroup(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(taxGroups)
        .set(patch)
        .where(and(eq(taxGroups.orgId, orgId), eq(taxGroups.id, id)))
        .returning()
      return row ?? null
    },
    async replaceGroupMembers(orgId, groupId, members, tx) {
      await ex(tx)
        .delete(taxGroupMembers)
        .where(and(eq(taxGroupMembers.orgId, orgId), eq(taxGroupMembers.groupId, groupId)))
      if (members.length === 0) return []
      return ex(tx)
        .insert(taxGroupMembers)
        .values(members.map((m) => ({ ...m, orgId, groupId })))
        .returning()
    },
    async deleteGroup(orgId, id, tx) {
      const run = async (t: Tx | DB) => {
        await t
          .delete(taxGroupMembers)
          .where(and(eq(taxGroupMembers.orgId, orgId), eq(taxGroupMembers.groupId, id)))
        const rows = await t
          .delete(taxGroups)
          .where(and(eq(taxGroups.orgId, orgId), eq(taxGroups.id, id)))
          .returning({ id: taxGroups.id })
        return rows.length > 0
      }
      return tx ? run(tx) : db.transaction((t) => run(t))
    },

    async listClasses(orgId, tx) {
      return ex(tx).select().from(taxClasses).where(eq(taxClasses.orgId, orgId)).orderBy(asc(taxClasses.kind), asc(taxClasses.code))
    },
    async updateClass(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(taxClasses)
        .set(patch)
        .where(and(eq(taxClasses.orgId, orgId), eq(taxClasses.id, id)))
        .returning()
      return row ?? null
    },
    async deleteClass(orgId, id, tx) {
      const rows = await ex(tx)
        .delete(taxClasses)
        .where(and(eq(taxClasses.orgId, orgId), eq(taxClasses.id, id)))
        .returning({ id: taxClasses.id })
      return rows.length > 0
    },
    async countClassRefs(orgId, id, tx) {
      const [ruleRefs] = await ex(tx)
        .select({ n: sql<number>`count(*)::int` })
        .from(taxRules)
        .where(and(eq(taxRules.orgId, orgId), or(eq(taxRules.itemClassId, id), eq(taxRules.partyClassId, id))))
      const [profileRefs] = await ex(tx)
        .select({ n: sql<number>`count(*)::int` })
        .from(taxPartyProfiles)
        .where(and(eq(taxPartyProfiles.orgId, orgId), eq(taxPartyProfiles.partyClassId, id)))
      return (ruleRefs?.n ?? 0) + (profileRefs?.n ?? 0)
    },

    async listRules(orgId, tx) {
      return ex(tx).select().from(taxRules).where(eq(taxRules.orgId, orgId)).orderBy(asc(taxRules.priority))
    },
    async updateRule(orgId, id, patch, tx) {
      try {
        const [row] = await ex(tx)
          .update(taxRules)
          .set(patch)
          .where(and(eq(taxRules.orgId, orgId), eq(taxRules.id, id)))
          .returning()
        return row ? { ok: true as const, row } : { ok: false as const, reason: "not_found" as const }
      } catch (err) {
        if (isUniqueViolation(err, "ux_tax_rule_org_priority")) return { ok: false as const, reason: "priority_taken" as const }
        throw err
      }
    },
    async deleteRule(orgId, id, tx) {
      const rows = await ex(tx)
        .delete(taxRules)
        .where(and(eq(taxRules.orgId, orgId), eq(taxRules.id, id)))
        .returning({ id: taxRules.id })
      return rows.length > 0
    },

    async listPartyProfiles(orgId, tx) {
      return ex(tx).select().from(taxPartyProfiles).where(eq(taxPartyProfiles.orgId, orgId)).orderBy(asc(taxPartyProfiles.createdAt))
    },
    async findPartyProfileById(orgId, id, tx) {
      const [row] = await ex(tx)
        .select()
        .from(taxPartyProfiles)
        .where(and(eq(taxPartyProfiles.orgId, orgId), eq(taxPartyProfiles.id, id)))
        .limit(1)
      return row ?? null
    },
    async deletePartyProfile(orgId, id, tx) {
      const rows = await ex(tx)
        .delete(taxPartyProfiles)
        .where(and(eq(taxPartyProfiles.orgId, orgId), eq(taxPartyProfiles.id, id)))
        .returning({ id: taxPartyProfiles.id })
      return rows.length > 0
    },
  }
}
