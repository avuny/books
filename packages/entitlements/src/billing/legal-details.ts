import { eq } from "drizzle-orm"
import { platformSettings, type DB, type Tx } from "@avuny/db"
import {
  LegalDetailsSchema,
  type LegalDetails,
} from "@avuny/contracts/entitlement"

export const LEGAL_DETAILS_SETTING_KEY = "billing.legal_details"

/** Receipt legal details are data, edited in the admin app. Empty object until set. */
export async function loadLegalDetails(tx: DB | Tx): Promise<LegalDetails> {
  const [row] = await tx
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, LEGAL_DETAILS_SETTING_KEY))
  const parsed = LegalDetailsSchema.safeParse(row?.value)
  return parsed.success ? parsed.data : {}
}
