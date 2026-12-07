import { z } from "@avuny/zod"

/** Cash and bank accounts (FEATURES-SPEC 5.2, feature.payment_accounts). */

/**
 * `cash`/`bank` are organisation-marked settlement accounts. `clearing` is system-managed
 * provider clearing (POS Card Clearing): never a default, never setup-counted, and not
 * available cash. It cannot be created through the API.
 */
export const PAYMENT_ACCOUNT_KINDS = ["cash", "bank", "clearing"] as const
export const MARKABLE_PAYMENT_ACCOUNT_KINDS = ["cash", "bank"] as const
export type PaymentAccountKind = (typeof PAYMENT_ACCOUNT_KINDS)[number]

export const PaymentAccountErrorCode = {
  PAYMENT_ACCOUNT_NOT_FOUND: "PAYMENT_ACCOUNT_NOT_FOUND",
  PAYMENT_ACCOUNT_ACCOUNT_INVALID: "PAYMENT_ACCOUNT_ACCOUNT_INVALID",
  PAYMENT_ACCOUNT_ALREADY_MARKED: "PAYMENT_ACCOUNT_ALREADY_MARKED",
  PAYMENT_ACCOUNT_IS_DEFAULT: "PAYMENT_ACCOUNT_IS_DEFAULT",
} as const
export type PaymentAccountErrorCode =
  (typeof PaymentAccountErrorCode)[keyof typeof PaymentAccountErrorCode]

export const PaymentAccountDtoSchema = z.object({
  id: z.string().uuid(),
  accountId: z.string().uuid(),
  accountCode: z.string(),
  accountName: z.string(),
  kind: z.enum(PAYMENT_ACCOUNT_KINDS),
  isDefaultReceipt: z.boolean(),
  isDefaultPayment: z.boolean(),
})
export type PaymentAccountDto = z.infer<typeof PaymentAccountDtoSchema>

export const PaymentAccountListResponseSchema = z.object({
  items: z.array(PaymentAccountDtoSchema),
})
export type PaymentAccountListResponse = z.infer<
  typeof PaymentAccountListResponseSchema
>

export const CreatePaymentAccountBodySchema = z.object({
  accountId: z.string().uuid(),
  kind: z.enum(MARKABLE_PAYMENT_ACCOUNT_KINDS),
})
export type CreatePaymentAccountBody = z.infer<
  typeof CreatePaymentAccountBodySchema
>

/** Both defaults are set together, each one a payment account id (the row id, not the ledger account id). */
export const SetPaymentAccountDefaultsBodySchema = z.object({
  receiptPaymentAccountId: z.string().uuid(),
  paymentPaymentAccountId: z.string().uuid(),
})
export type SetPaymentAccountDefaultsBody = z.infer<
  typeof SetPaymentAccountDefaultsBodySchema
>
