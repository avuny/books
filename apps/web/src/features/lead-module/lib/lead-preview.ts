import type {
  PartyEmailDto,
  PartyPhoneDto,
  PartyType,
} from "@avuny/contracts/party"

import type { LeadDto } from "../types.js"

/** What the convert dialog shows as "the Party that will be created". */
export interface LeadConvertPreview {
  displayName: string
  partyType: PartyType
  emails: PartyEmailDto[]
  phones: PartyPhoneDto[]
}

/**
 * Builds the conversion preview from the Lead contact snapshot (SPEC §7).
 * Same mapping as the server conversion (LP2): `ORGANIZATION` when a company
 * name is set, else `PERSON`; display name is company ?? contact name;
 * snapshot email/phone become the primary contact rows. No linking: the
 * preview never names an existing Party (D-CRM-2).
 */
export function buildConvertPreview(
  lead: Pick<LeadDto, "companyName" | "contactName" | "email" | "phone">,
): LeadConvertPreview {
  const companyName = lead.companyName?.trim() || null
  return {
    displayName: companyName ?? lead.contactName,
    partyType: companyName ? "ORGANIZATION" : "PERSON",
    emails: lead.email
      ? [
          {
            id: "preview-email",
            email: lead.email,
            label: null,
            isPrimary: true,
          },
        ]
      : [],
    phones: lead.phone
      ? [
          {
            id: "preview-phone",
            phone: lead.phone,
            label: null,
            isPrimary: true,
          },
        ]
      : [],
  }
}
