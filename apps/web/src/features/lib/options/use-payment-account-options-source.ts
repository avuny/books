/**
 * The payout picker's source (#2049): the ledger accounts an organization
 * marked as a cash or bank account, cursor-paginated over the accounting
 * options endpoint. The id is the ledger account's, which is what a payout's
 * `paymentAccountId` is resolved as by the payment-account port (F1 #669).
 *
 * Lives here rather than in the expenses module because the resource is
 * accounting's, and the same source will serve any other payout-shaped form.
 */
import {
  getListPaymentAccountOptionsQueryKey,
  listPaymentAccountOptions,
} from "@/api/accounting"
import { useCursorOptions } from "@/features/lib/options/use-cursor-options"
import type { AsyncOptionsSource } from "@workspace/ui/blocks/form"

export function usePaymentAccountOptions(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getListPaymentAccountOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await listPaymentAccountOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data
    },
  })
}
