import { CreatePartySchema, UpdatePartySchema, type TargetField } from "@avuny/contracts"
import { makeDescriptor, t } from "./make.js"
import type { EntityDescriptor } from "./types.js"

const low = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "")
const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined)

/** Contact columns are import only: the export has no list columns for them yet. */
const importOnly = (f: TargetField): TargetField => ({ ...f, exportable: false })

/** Flat file columns to the aggregate the party service takes: one primary email, phone and address. */
function prepare(role: "CUSTOMER" | "VENDOR") {
  return (row: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = {
      roles: [role],
      partyType: text(row.partyType)?.toUpperCase() ?? "ORGANIZATION",
      displayName: row.displayName,
      legalName: row.legalName,
      taxNumber: row.taxNumber,
      website: row.website,
      notes: row.notes,
    }
    const email = text(row.email)
    const phone = text(row.phone)
    const line = text(row.addressLine1)
    out.emails = email ? [{ email, isPrimary: true }] : []
    out.phones = phone ? [{ phone, isPrimary: true }] : []
    out.addresses = line
      ? [{ addressLine1: line, city: row.city, state: row.state, postalCode: row.postalCode, countryCode: row.countryCode, isPrimary: true }]
      : []
    return out
  }
}

function partyDescriptor(role: "CUSTOMER" | "VENDOR"): EntityDescriptor {
  const key = role === "CUSTOMER" ? "customer" : "vendor"
  return makeDescriptor({
    key,
    label: role === "CUSTOMER" ? { en: "Customers", ar: "العملاء" } : { en: "Vendors", ar: "الموردون" },
    permissions: { create: `create:${key}`, update: `update:${key}` },
    targets: [
      t("displayName", "Name", "الاسم", "text", true),
      t("partyType", "Type (PERSON or ORGANIZATION)", "النوع (شخص أو منظمة)", "enum"),
      t("legalName", "Legal name", "الاسم القانوني", "text"),
      t("taxNumber", "Tax number", "الرقم الضريبي", "text"),
      t("website", "Website", "الموقع", "text"),
      t("notes", "Notes", "ملاحظات", "text"),
      importOnly(t("email", "Email", "البريد الإلكتروني", "text")),
      importOnly(t("phone", "Phone", "الهاتف", "text")),
      importOnly(t("addressLine1", "Address", "العنوان", "text")),
      importOnly(t("city", "City", "المدينة", "text")),
      importOnly(t("state", "State", "الولاية", "text")),
      importOnly(t("postalCode", "Postal code", "الرمز البريدي", "text")),
      importOnly(t("countryCode", "Country code", "رمز الدولة", "text")),
    ],
    naturalKey: ["taxNumber", "displayName"],
    matchKeys: (row) => [...(text(row.taxNumber) ? [`tax:${low(row.taxNumber)}`] : []), ...(text(row.displayName) ? [`name:${low(row.displayName)}`] : [])],
    prepare: prepare(role),
    schema: CreatePartySchema,
    // The create schema carries refinements (hasExactlyOnePrimary on the contact collections), so
    // zod has no partial() for it. Update rows validate against the PATCH schema instead: every
    // field optional, contact refinements applied only to the collections the row supplies. A
    // blank required cell (for example displayName) keeps the existing value and must not fail
    // solely for being blank (#778, owner decision 2026-12-05).
    updateSchema: UpdatePartySchema,
  })
}

export const customersDescriptor = partyDescriptor("CUSTOMER")
export const vendorsDescriptor = partyDescriptor("VENDOR")
