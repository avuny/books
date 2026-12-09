/**
 * Party pure helpers. No I/O, unit-testable.
 * Mirrors the web's party form mapping
 * (`apps/web/src/features/party-module/forms/`).
 */
import {
  CreatePartySchema,
  type CreatePartyInput,
  type PartyAddressDto,
  type PartyDto,
  type PartyEmailDto,
  type PartyListItemDto,
  type PartyPhoneDto,
  type PartyRole,
  type PartyType,
} from '@avuny/contracts/party';

/** The primary contact of a collection, or the first one, or null. */
export function primaryEmail(
  party: PartyDto | PartyListItemDto,
): string | null {
  if ('emails' in party) {
    return (
      party.emails.find((e) => e.isPrimary)?.email ??
      party.emails[0]?.email ??
      null
    );
  }
  return party.primaryEmail;
}

export function primaryPhone(
  party: PartyDto | PartyListItemDto,
): string | null {
  if ('phones' in party) {
    return (
      party.phones.find((p) => p.isPrimary)?.phone ??
      party.phones[0]?.phone ??
      null
    );
  }
  return party.primaryPhone;
}

export function primaryAddress(party: PartyDto): PartyAddressDto | null {
  return (
    party.addresses.find((a) => a.isPrimary) ?? party.addresses[0] ?? null
  );
}

/** True when the party holds the role and it is active. */
export function hasActiveRole(party: PartyDto, role: PartyRole): boolean {
  return party.roles.some((r) => r.role === role && r.isActive);
}

export function isPartyActive(party: PartyDto, role: PartyRole): boolean {
  return hasActiveRole(party, role);
}

/* ------------------------- create-form payload ------------------------- */

export interface PartyFormValues {
  role: PartyRole;
  alsoAddOppositeRole: boolean;
  partyType: PartyType;
  salutation: string;
  displayName: string;
  legalName: string;
  taxNumber: string;
  website: string;
  notes: string;
  email: string;
  phone: string;
  addressLine1: string;
  city: string;
  countryCode: string;
}

export type BuildPartyResult =
  | { ok: true; data: CreatePartyInput }
  | {
      ok: false;
      /**
       * Every failing field, keyed by the form field the view renders
       * (`displayName`, `website`, `email`, …). `form` is a failure
       * no field owns. Values are copy keys the container maps to
       * translated text (`required`, `invalidEmail`) or a raw Zod
       * issue message, shown as-is. All issues are returned — the old
       * shape returned only the first one, so a failure on any field
       * other than displayName/email set an error on a key the view
       * never rendered and the submit failed silently.
       */
      errors: Record<string, string>;
    };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Schema paths that do not match a form field name one-to-one (the
 * single contact entries are nested collections in the schema).
 */
const SCHEMA_PATH_TO_FORM_FIELD: Record<string, string> = {
  'emails.0.email': 'email',
  'emails': 'email',
  'phones.0.phone': 'phone',
  'phones': 'phone',
  'addresses.0.addressLine1': 'addressLine1',
  'addresses.0.city': 'city',
  'addresses.0.countryCode': 'countryCode',
  'addresses': 'addressLine1',
};

/** Fields the view renders an inline error for. Anything else is form-level. */
const FORM_FIELDS = new Set([
  'displayName',
  'legalName',
  'taxNumber',
  'website',
  'notes',
  'email',
  'phone',
  'addressLine1',
  'city',
  'countryCode',
  'salutation',
  'partyType',
]);

function schemaPathToFormField(path: readonly (string | number | symbol)[]): string {
  const dotted = path.map((segment) => String(segment)).join('.');
  const mapped = SCHEMA_PATH_TO_FORM_FIELD[dotted];
  if (mapped) return mapped;
  const first = path[0];
  if (typeof first === 'string' && FORM_FIELDS.has(first)) return first;
  return 'form';
}

/**
 * Turn form values into a `CreatePartyInput`, validated by the
 * contract schema. Single contact entries only (one email, one
 * phone, one address — each primary when present); the web form
 * supports up to 10 of each, which the phone defers.
 *
 * Field errors map to the form field they belong to so the view can
 * render them inline; the schema message itself is a dev string, so
 * the container replaces it with the contracts copy for the two
 * user-facing cases (required display name, bad email) and shows the
 * raw message for the rest. Every failing field is returned, so no
 * failure is silent.
 */
export function buildCreatePartyPayload(
  values: PartyFormValues,
): BuildPartyResult {
  const displayName = values.displayName.trim();
  if (!displayName) {
    return { ok: false, errors: { displayName: 'required' } };
  }
  const email = values.email.trim();
  if (email && !EMAIL_RE.test(email)) {
    return { ok: false, errors: { email: 'invalidEmail' } };
  }
  const opposite: PartyRole =
    values.role === 'CUSTOMER' ? 'VENDOR' : 'CUSTOMER';
  const roles: PartyRole[] = values.alsoAddOppositeRole
    ? [values.role, opposite]
    : [values.role];

  const parsed = CreatePartySchema.safeParse({
    roles,
    partyType: values.partyType,
    salutation:
      values.partyType === 'PERSON' && values.salutation
        ? values.salutation
        : undefined,
    displayName,
    legalName: values.legalName.trim() || undefined,
    taxNumber: values.taxNumber.trim() || undefined,
    website: values.website.trim() || undefined,
    notes: values.notes.trim() || undefined,
    emails: email
      ? [{ email: email.toLowerCase(), label: null, isPrimary: true }]
      : [],
    phones: values.phone.trim()
      ? [{ phone: values.phone.trim(), label: null, isPrimary: true }]
      : [],
    addresses: values.addressLine1.trim()
      ? [
          {
            label: null,
            addressLine1: values.addressLine1.trim(),
            addressLine2: null,
            city: values.city.trim() || null,
            state: null,
            postalCode: null,
            countryCode: values.countryCode.trim()
              ? values.countryCode.trim().toUpperCase()
              : null,
            isPrimary: true,
          },
        ]
      : [],
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = schemaPathToFormField(issue.path);
      // First issue wins per field; every failing field is reported.
      if (!(field in errors)) errors[field] = issue.message;
    }
    return { ok: false, errors };
  }
  return { ok: true, data: parsed.data };
}

/** A one-line address for the detail view; null when there is no address. */
export function formatAddress(address: PartyAddressDto | null): string | null {
  if (!address) return null;
  const parts = [
    address.addressLine1,
    address.city,
    address.state,
    address.postalCode,
    address.countryCode,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

export type { PartyEmailDto, PartyPhoneDto };
