import { InventoryAdjustmentErrorCode as Err } from "@avuny/contracts"

/**
 * Whether an adjustment line needs a batch, and whether the batch it carries can be honoured (#1618).
 *
 * One rule, three call sites: create, update and the stock preview. The requirement follows the module
 * that makes batches exist, not only the item's stored flag. Read alone, the flag made an organization
 * without `inventory_advanced` unpostable for any item stored batch-tracked - created while the module was
 * on, or before #1313 stopped forcing the flag - because the batch the line had to supply could not exist
 * and `GET /batches` answers 403 there (`module-gate.ts`).
 *
 * `batchModuleOn` is the same answer `item.rules.ts` takes: with the module off, batch tracking is not
 * forced on an item, so it is not required on the movement either. A batch supplied anyway is refused
 * rather than accepted and ignored - nothing on that organization can validate it.
 *
 * `required` means "this line needs a batch and was not given one". Create and update turn that into
 * `INVENTORY_ADJUSTMENT_BATCH_REQUIRED`; the stock preview reports it so the form can ask, which is the
 * #994 behaviour and is kept.
 */
export type BatchCheck =
  | { ok: true; supplied: boolean; required: boolean }
  | {
      ok: false
      error:
        | typeof Err.INVENTORY_ADJUSTMENT_BATCH_REQUIRED
        | typeof Err.INVENTORY_ADJUSTMENT_BATCH_NOT_TRACKED
    }

export function batchRequirement(
  itemIsBatchTracked: boolean,
  batchId: string | null | undefined,
  batchModuleOn: boolean
): BatchCheck {
  const supplied = batchId != null && batchId !== ""
  // No batch can exist or be validated on this organization, so none may be required or accepted.
  if (!batchModuleOn || !itemIsBatchTracked) {
    return supplied
      ? { ok: false, error: Err.INVENTORY_ADJUSTMENT_BATCH_NOT_TRACKED }
      : { ok: true, supplied: false, required: false }
  }
  return supplied
    ? { ok: true, supplied: true, required: false }
    : { ok: true, supplied: false, required: true }
}
