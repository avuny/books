/** Supplier credit note constants: the supplier's credit for goods that were billed and then returned. */

export const SUPPLIER_CREDIT_NOTE_STATUSES = ["DRAFT", "POSTED", "REVERSED"] as const
export type SupplierCreditNoteStatus = (typeof SUPPLIER_CREDIT_NOTE_STATUSES)[number]

export const SUPPLIER_CREDIT_NOTE_NUMBER_PREFIX = "SCN-"
export const SUPPLIER_CREDIT_NOTE_NUMBER_PAD = 6
export const SUPPLIER_CREDIT_NOTE_NUMBER_REGEX = /^SCN-[0-9]{6,}$/ // ck_supplier_credit_note_number_fmt

export const SUPPLIER_CREDIT_NOTE_REFERENCE_MAX_LENGTH = 100
export const SUPPLIER_CREDIT_NOTE_REASON_MAX_LENGTH = 500
export const SUPPLIER_CREDIT_NOTE_NOTES_MAX_LENGTH = 1000
export const SUPPLIER_CREDIT_NOTE_MAX_LINES = 500
export const SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT = 999_999_999_999_999

export const SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS = {
  CREATED: "supplier_credit_note.created",
  UPDATED: "supplier_credit_note.updated",
  DELETED: "supplier_credit_note.deleted",
  POSTED: "supplier_credit_note.posted",
  REVERSED: "supplier_credit_note.reversed",
  APPLIED: "supplier_credit_note.applied",
  REFUNDED: "supplier_credit_note.refunded",
} as const
