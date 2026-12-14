import { eq } from "drizzle-orm"
import { platformSettings, type DB, type Tx } from "@avuny/db"
import {
  BankTransferDetailsSchema,
  type BankTransferDetails,
} from "@avuny/contracts/entitlement"

export const BANK_TRANSFER_SETTING_KEY = "billing.bank_transfer"

/** Bank details are data, edited in the admin app. Null until set (or when the stored value is invalid). */
export async function loadBankTransferDetails(
  tx: DB | Tx
): Promise<BankTransferDetails | null> {
  const [row] = await tx
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, BANK_TRANSFER_SETTING_KEY))
  const parsed = BankTransferDetailsSchema.safeParse(row?.value)
  return parsed.success ? parsed.data : null
}
