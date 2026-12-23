import {
  canAccess,
  parsePermissionKey,
  type EffectivePermissions,
  type PermissionKey,
} from "@avuny/contracts"

/**
 * The grants a quick sale's selling path needs, in step order (#1858).
 *
 * Every document step runs as the cashier, so a sale is four posting lifecycles under the cashier's own
 * permissions: the order is created and confirmed, the delivery step reads that order back before creating
 * and posting the delivery, the invoice is created from the delivery and posted, and the payment step
 * reads the invoice before creating and posting the payment. A cashier missing any one of these used to
 * find out part-way through, after an earlier step had already written a document — and the cleanup that
 * removes that document needs a `delete` grant the same role may not hold, so a denied sale could leave
 * an unreferenced DRAFT order behind that nothing reports.
 *
 * The compensation grants (`delete:*` on the four documents, `cancel:sales-order`, `reverse:*`) are
 * deliberately not in this list. Requiring them before a sale would refuse sales that would have
 * completed, and whether a cashier must hold compensation rights at all is the owner's decision in
 * #1858 (options A–D), not something a preflight should settle by code. A sale that fails for a
 * non-permission reason still unwinds as the cashier; that residue is what A–D decides.
 */
export const POS_SALE_REQUIRED_PERMISSIONS: readonly PermissionKey[] = [
  "create:sales-order",
  "confirm:sales-order",
  "read:sales-order",
  "create:sales-delivery",
  "post:sales-delivery",
  "create:sales-invoice",
  "post:sales-invoice",
  "read:sales-invoice",
  "create:customer-payment",
  "post:customer-payment",
]

/**
 * Which of the selling-path grants this actor does not hold, in step order. Empty means the sale may
 * start: every step's permission check will pass, so no step can be refused for a missing grant after
 * an earlier step has written a document.
 */
export function missingPosSalePermissions(
  effective: EffectivePermissions
): PermissionKey[] {
  return POS_SALE_REQUIRED_PERMISSIONS.filter((key) => {
    const { action, resource } = parsePermissionKey(key)
    return !canAccess(effective, { action, resource })
  })
}
