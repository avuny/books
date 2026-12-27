import { and, asc, eq, inArray, isNotNull, isNull, gt, gte, or, lte, sql } from "drizzle-orm"
import {
  mergeTranslationPatch,
  taxClasses,
  taxCodes,
  taxGroupMembers,
  taxGroups,
  taxLines,
  taxPartyProfiles,
  taxPolicies,
  taxRates,
  taxRules,
  salesInvoices,
  vendorBills,
  salesCreditNotes,
  salesReturns,
  supplierCreditNotes,
  journalEntryLines,
  accountMappings,
  items,
  itemCategories,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import { TAX_RECONCILIATION_KEYS, type TaxJournalTotal, type TaxReportLine } from "@avuny/contracts"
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
      // A supplied map merges in one statement (#2075), so two writers touching
      // different locales both land; read-modify-write is the review rejection.
      const { nameTranslations, ...rest } = patch
      const [row] = await ex(tx)
        .update(taxCodes)
        .set({
          ...rest,
          ...(nameTranslations && Object.keys(nameTranslations).length > 0
            ? { nameTranslations: mergeTranslationPatch(taxCodes.nameTranslations, nameTranslations) }
            : {}),
        })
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

    /**
     * Reports read snapshot lines of POSTED documents only (SPEC section 7). A document type is listed once its module
     * writes snapshots and has a header to join; sales invoices are the first. Each adopting module adds its type.
     */
    async listReportLines(orgId, from, to, limit, tx) {
      const query = ex(tx)
        .select({
          documentType: taxLines.documentType,
          documentId: taxLines.documentId,
          documentNumber: sql<string>`coalesce(${salesInvoices.number}, ${salesCreditNotes.number}, ${vendorBills.number}, ${supplierCreditNotes.number})`,
          lineId: taxLines.lineId,
          taxCodeId: taxLines.taxCodeId,
          code: taxCodes.code,
          kind: taxCodes.kind,
          behavior: taxLines.behavior,
          recoverable: taxLines.recoverable,
          rateBps: taxLines.rateBps,
          baseMinor: taxLines.baseMinor,
          taxMinor: taxLines.taxMinor,
          taxDate: taxLines.taxDate,
        })
        .from(taxLines)
        .innerJoin(taxCodes, and(eq(taxCodes.orgId, taxLines.orgId), eq(taxCodes.id, taxLines.taxCodeId)))
        .leftJoin(
          salesInvoices,
          and(eq(salesInvoices.orgId, taxLines.orgId), eq(salesInvoices.id, taxLines.documentId), eq(taxLines.documentType, "SALES_INVOICE"))
        )
        .leftJoin(
          vendorBills,
          and(eq(vendorBills.orgId, taxLines.orgId), eq(vendorBills.id, taxLines.documentId), eq(taxLines.documentType, "VENDOR_BILL"))
        )
        .leftJoin(
          salesCreditNotes,
          and(eq(salesCreditNotes.orgId, taxLines.orgId), eq(salesCreditNotes.id, taxLines.documentId), eq(taxLines.documentType, "SALES_CREDIT_NOTE"))
        )
        .leftJoin(
          supplierCreditNotes,
          and(eq(supplierCreditNotes.orgId, taxLines.orgId), eq(supplierCreditNotes.id, taxLines.documentId), eq(taxLines.documentType, "SUPPLIER_CREDIT_NOTE"))
        )
        .where(
          and(
            eq(taxLines.orgId, orgId),
            // Only POSTED documents are reported. A draft has no snapshot and a reversed one nets out of the journal.
            or(eq(salesInvoices.status, "POSTED"), eq(salesCreditNotes.status, "POSTED"), eq(vendorBills.status, "POSTED"), eq(supplierCreditNotes.status, "POSTED")),
            gte(taxLines.taxDate, from),
            lte(taxLines.taxDate, to)
          )
        )
        .orderBy(asc(taxLines.taxDate), asc(sql`coalesce(${salesInvoices.number}, ${salesCreditNotes.number}, ${vendorBills.number}, ${supplierCreditNotes.number})`), asc(taxLines.lineId), asc(taxLines.position))
      const rows = await (limit === undefined ? query : query.limit(limit))
      return rows.map(
        (r): TaxReportLine => ({
          ...r,
          kind: r.kind as TaxReportLine["kind"],
          behavior: r.behavior as TaxReportLine["behavior"],
          baseMinor: String(r.baseMinor),
          taxMinor: String(r.taxMinor),
        })
      )
    },
    /**
     * #2164 option C: posted sales returns in the period with no POSTED credit note against them. Read only, and
     * narrower on purpose than the sales-return module's `hasLiveCreditNote`, which counts any note that is not
     * REVERSED: a DRAFT note has reversed no output tax yet, so it does not clear a return here.
     */
    async listPostedReturnsWithoutCreditNote(orgId, from, to, limit, tx) {
      const withoutPostedNote = sql`not exists (
        select 1 from ${salesCreditNotes}
        where ${salesCreditNotes.orgId} = ${salesReturns.orgId}
          and ${salesCreditNotes.salesReturnId} = ${salesReturns.id}
          and ${salesCreditNotes.status} = 'POSTED'
      )`
      const where = and(
        eq(salesReturns.orgId, orgId),
        eq(salesReturns.status, "POSTED"),
        isNull(salesReturns.reversedAt),
        gte(salesReturns.returnDate, from),
        lte(salesReturns.returnDate, to),
        withoutPostedNote
      )
      const [counted] = await ex(tx).select({ total: sql<number>`count(*)::int` }).from(salesReturns).where(where)
      const rows = await ex(tx)
        .select({
          salesReturnId: salesReturns.id,
          number: salesReturns.number,
          returnDate: salesReturns.returnDate,
          postedAt: salesReturns.postedAt,
          customerName: salesReturns.customerNameSnapshot,
          partyId: salesReturns.partyId,
        })
        .from(salesReturns)
        .where(where)
        .orderBy(asc(salesReturns.returnDate), asc(salesReturns.number))
        .limit(limit)
      return {
        count: counted?.total ?? 0,
        rows: rows.map((r) => ({ ...r, postedAt: r.postedAt?.toISOString() ?? null })),
      }
    },
    async journalTaxTotals(orgId, from, to, tx) {
      const keys = sql.join(
        TAX_RECONCILIATION_KEYS.map((k) => sql`${k}`),
        sql`, `
      )
      const res = await ex(tx).execute(sql`
        SELECT m.mapping_key::text AS key,
               COALESCE(SUM(CASE WHEN m.mapping_key IN ('OUTPUT_TAX', 'WITHHOLDING_TAX_PAYABLE')
                                 THEN l.credit - l.debit ELSE l.debit - l.credit END), 0)::text AS minor
          FROM ${journalEntryLines} l
          JOIN ${accountMappings} m ON m.org_id = l.org_id AND m.account_id = l.account_id
         WHERE l.org_id = ${orgId}
           AND m.mapping_key::text IN (${keys})
           AND l.journal_entry_id IN (
             SELECT i.journal_entry_id
               FROM ${salesInvoices} i
              WHERE i.org_id = ${orgId}
                AND i.status = 'POSTED'
                AND i.journal_entry_id IS NOT NULL
                AND EXISTS (
                  SELECT 1 FROM ${taxLines} t
                   WHERE t.org_id = i.org_id AND t.document_type = 'SALES_INVOICE' AND t.document_id = i.id
                     AND t.tax_date >= ${from} AND t.tax_date <= ${to}
                )
             UNION
             SELECT b.journal_entry_id
               FROM ${vendorBills} b
              WHERE b.org_id = ${orgId}
                AND b.status = 'POSTED'
                AND b.journal_entry_id IS NOT NULL
                AND EXISTS (
                  SELECT 1 FROM ${taxLines} t
                   WHERE t.org_id = b.org_id AND t.document_type = 'VENDOR_BILL' AND t.document_id = b.id
                     AND t.tax_date >= ${from} AND t.tax_date <= ${to}
                )
             UNION
             SELECT c.journal_entry_id
               FROM ${salesCreditNotes} c
              WHERE c.org_id = ${orgId}
                AND c.status = 'POSTED'
                AND c.journal_entry_id IS NOT NULL
                AND EXISTS (
                  SELECT 1 FROM ${taxLines} t
                   WHERE t.org_id = c.org_id AND t.document_type = 'SALES_CREDIT_NOTE' AND t.document_id = c.id
                     AND t.tax_date >= ${from} AND t.tax_date <= ${to}
                )
             UNION
             SELECT s.journal_entry_id
               FROM ${supplierCreditNotes} s
              WHERE s.org_id = ${orgId}
                AND s.status = 'POSTED'
                AND s.journal_entry_id IS NOT NULL
                AND EXISTS (
                  SELECT 1 FROM ${taxLines} t
                   WHERE t.org_id = s.org_id AND t.document_type = 'SUPPLIER_CREDIT_NOTE' AND t.document_id = s.id
                     AND t.tax_date >= ${from} AND t.tax_date <= ${to}
                )
           )
         GROUP BY m.mapping_key
      `)
      const rows = (Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? [])) as { key: string; minor: string }[]
      return rows.map((r): TaxJournalTotal => ({ key: r.key as TaxJournalTotal["key"], minor: String(r.minor) }))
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
      const { nameTranslations, ...rest } = patch
      const [row] = await ex(tx)
        .update(taxGroups)
        .set({
          ...rest,
          ...(nameTranslations && Object.keys(nameTranslations).length > 0
            ? { nameTranslations: mergeTranslationPatch(taxGroups.nameTranslations, nameTranslations) }
            : {}),
        })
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
      const { nameTranslations, ...rest } = patch
      const [row] = await ex(tx)
        .update(taxClasses)
        .set({
          ...rest,
          ...(nameTranslations && Object.keys(nameTranslations).length > 0
            ? { nameTranslations: mergeTranslationPatch(taxClasses.nameTranslations, nameTranslations) }
            : {}),
        })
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

    /* ---------- coverage (#1816): the rows that decide whether any line can reach a rule ---------- */

    async listItemClassIdsInUse(orgId, tx) {
      const itemRows = await ex(tx)
        .selectDistinct({ id: items.taxClassId })
        .from(items)
        .where(and(eq(items.orgId, orgId), isNotNull(items.taxClassId)))
      const categoryRows = await ex(tx)
        .selectDistinct({ id: itemCategories.taxClassId })
        .from(itemCategories)
        .where(and(eq(itemCategories.orgId, orgId), isNotNull(itemCategories.taxClassId)))
      const ids = new Set<string>()
      for (const row of [...itemRows, ...categoryRows]) if (row.id !== null) ids.add(row.id)
      return [...ids]
    },

    async listPartyClassIdsInUse(orgId, tx) {
      const rows = await ex(tx)
        .selectDistinct({ id: taxPartyProfiles.partyClassId })
        .from(taxPartyProfiles)
        .where(and(eq(taxPartyProfiles.orgId, orgId), isNotNull(taxPartyProfiles.partyClassId)))
      const ids = new Set<string>()
      for (const row of rows) if (row.id !== null) ids.add(row.id)
      return [...ids]
    },

    async listAllRates(orgId, tx) {
      return ex(tx).select().from(taxRates).where(eq(taxRates.orgId, orgId))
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
