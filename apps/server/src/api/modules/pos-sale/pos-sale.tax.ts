import { and, eq } from "drizzle-orm"
import { taxCodes, type DB } from "@avuny/db"
import {
  resolveLineTaxClassification,
  type RuleCandidate,
} from "@avuny/contracts"
import { getTaxRepository } from "../tax/deps.js"
import type { PosTaxResolution } from "./pos-sale.tax-status.js"
import { posTaxFromClassification } from "./pos-sale.tax-status.js"

/**
 * Resolve the sale's tax from the organization's own rules. Items and categories do not carry a tax class yet
 * (#1041's schema step), so both class inputs are null and only the explicit default rule can answer today; when
 * the columns land they are read here and nothing else changes.
 */
export async function resolvePosTax(
  db: DB,
  orgId: string,
  taxDate: string
): Promise<PosTaxResolution> {
  const rules = (await getTaxRepository().listActiveRules(
    orgId,
    taxDate
  )) as unknown as RuleCandidate[]
  const [active] = await db
    .select({ id: taxCodes.id })
    .from(taxCodes)
    .where(and(eq(taxCodes.orgId, orgId), eq(taxCodes.status, "ACTIVE")))
    .limit(1)
  const outcome = resolveLineTaxClassification(
    {
      itemClassId: null,
      categoryClassId: null,
      organizationHasTaxConfiguration: Boolean(active),
      context: { direction: "SALES", documentType: "SALES_INVOICE" },
    },
    rules
  )
  return posTaxFromClassification(outcome)
}
