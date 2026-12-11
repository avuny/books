import {
  type DB,
  type Tx,
  and,
  eq,
  hrApplicants,
  hrCertifications,
  hrExpenseClaims,
  salesInvoices,
  items,
  vendorBills,
} from "@avuny/db"
import type { AttachmentTargetType } from "@avuny/contracts/attachment"
import type { PermissionKey } from "@avuny/contracts"

/**
 * Registry of what a file can be attached to (attachments SPEC section 3). Each target type has
 * its own existence check (always scoped to the organization) and its own permissions: reading or
 * downloading a file needs `read` on the target, adding, deleting or restoring needs `update`.
 * A target type that is in the contracts list but not here is refused, so `party` stays closed
 * until its permission rule (customer or vendor role) is settled.
 */
export interface AttachmentTarget {
  read: PermissionKey
  write: PermissionKey
  exists(db: DB | Tx, orgId: string, id: string): Promise<boolean>
}

export const ATTACHMENT_TARGETS: Partial<
  Record<AttachmentTargetType, AttachmentTarget>
> = {
  sales_invoice: {
    read: "read:sales-invoice",
    write: "update:sales-invoice",
    async exists(db, orgId, id) {
      const [r] = await db
        .select({ id: salesInvoices.id })
        .from(salesInvoices)
        .where(and(eq(salesInvoices.orgId, orgId), eq(salesInvoices.id, id)))
      return !!r
    },
  },
  vendor_bill: {
    read: "read:vendor-bill",
    write: "update:vendor-bill",
    async exists(db, orgId, id) {
      const [r] = await db
        .select({ id: vendorBills.id })
        .from(vendorBills)
        .where(and(eq(vendorBills.orgId, orgId), eq(vendorBills.id, id)))
      return !!r
    },
  },
  item: {
    read: "read:item",
    write: "update:item",
    async exists(db, orgId, id) {
      const [r] = await db
        .select({ id: items.id })
        .from(items)
        .where(and(eq(items.orgId, orgId), eq(items.id, id)))
      return !!r
    },
  },
  // HR expenses (issue #470): receipts attach to a claim. Reading or
  // downloading a receipt needs `read` on the claim; adding, deleting
  // or restoring needs `update`. No file bytes live in HR tables.
  hr_expense_claim: {
    read: "read:hr-expense-claim",
    write: "update:hr-expense-claim",
    async exists(db, orgId, id) {
      const [r] = await db
        .select({ id: hrExpenseClaims.id })
        .from(hrExpenseClaims)
        .where(and(eq(hrExpenseClaims.orgId, orgId), eq(hrExpenseClaims.id, id)))
      return !!r
    },
  },
  // HR recruitment (issue #472, D-REC-10): CVs attach to an applicant.
  // Reading or downloading a CV needs `read` on the applicant; adding,
  // deleting or restoring needs `update`. No file bytes live in HR tables.
  hr_applicant: {
    read: "read:hr-applicant",
    write: "update:hr-applicant",
    async exists(db, orgId, id) {
      const [r] = await db
        .select({ id: hrApplicants.id })
        .from(hrApplicants)
        .where(and(eq(hrApplicants.orgId, orgId), eq(hrApplicants.id, id)))
      return !!r
    },
  },
  // HR training (issue #475, D-TRN-7): certificate documents attach
  // to a certification. Reading or downloading needs `read` on the
  // certification; adding, deleting or restoring needs `update`. No
  // file bytes live in HR tables.
  hr_certification: {
    read: "read:hr-certification",
    write: "update:hr-certification",
    async exists(db, orgId, id) {
      const [r] = await db
        .select({ id: hrCertifications.id })
        .from(hrCertifications)
        .where(
          and(
            eq(hrCertifications.orgId, orgId),
            eq(hrCertifications.id, id)
          )
        )
      return !!r
    },
  },
}
