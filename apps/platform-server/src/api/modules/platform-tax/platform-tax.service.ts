import { and, asc, count, eq } from "@avuny/db"
import { organizations, taxCodes, taxRates, type DB } from "@avuny/db"
import {
  PlatformTaxErrorCode as Code,
  type PlatformTaxCodeList,
  type PlatformTaxRateList,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"

/**
 * Back-office tax view (#1266, slice S1). Reads the tenant's tax tables; writes nothing.
 *
 * The rules this view shows are the tenant module's, not new ones: `tax_rates` carries no status,
 * the sign-off lives on `tax_codes`, and the effective range is half-open (`effective_to` exclusive,
 * null meaning open ended). Nothing here decides anything about a rate.
 */

const iso = (value: Date | string | null) =>
  value === null ? null : value instanceof Date ? value.toISOString() : value

/** Codes for one organisation with the number of rate rows each carries. */
export async function listTaxCodes(
  db: DB,
  orgId: string
): Promise<Result<PlatformTaxCodeList>> {
  const [org] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1)
  if (!org) {
    return fail({
      error: Code.ORGANIZATION_NOT_FOUND,
      msg: "Organization not found",
    })
  }

  const counts = await db
    .select({ taxCodeId: taxRates.taxCodeId, n: count() })
    .from(taxRates)
    .where(eq(taxRates.orgId, orgId))
    .groupBy(taxRates.taxCodeId)
  const byCode = new Map(counts.map((row) => [row.taxCodeId, Number(row.n)]))

  const rows = await db
    .select()
    .from(taxCodes)
    .where(eq(taxCodes.orgId, orgId))
    .orderBy(asc(taxCodes.code))

  return ok({
    data: {
      items: rows.map((row) => ({
        id: row.id,
        code: row.code,
        nameEn: row.nameEn,
        nameAr: row.nameAr,
        kind: row.kind,
        direction: row.direction,
        behavior: row.behavior,
        status: row.status,
        sourceRef: row.sourceRef,
        signedOffBy: row.signedOffBy,
        signedOffAt: iso(row.signedOffAt),
        systemKey: row.systemKey,
        rateCount: byCode.get(row.id) ?? 0,
      })),
    },
  })
}

/** The rate history of one code, oldest first, which is the order a reader checks it in. */
export async function listTaxRates(
  db: DB,
  orgId: string,
  codeId: string
): Promise<Result<PlatformTaxRateList>> {
  const [code] = await db
    .select({ id: taxCodes.id })
    .from(taxCodes)
    .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.id, codeId)))
    .limit(1)
  if (!code) {
    return fail({ error: Code.TAX_CODE_NOT_FOUND, msg: "Tax code not found" })
  }

  const rows = await db
    .select()
    .from(taxRates)
    .where(and(eq(taxRates.orgId, orgId), eq(taxRates.taxCodeId, codeId)))
    .orderBy(asc(taxRates.effectiveFrom))

  return ok({
    data: {
      items: rows.map((row) => ({
        id: row.id,
        rateBps: row.rateBps,
        effectiveFrom: row.effectiveFrom,
        effectiveTo: row.effectiveTo,
        note: row.note,
        createdAt: iso(row.createdAt) ?? "",
      })),
    },
  })
}
