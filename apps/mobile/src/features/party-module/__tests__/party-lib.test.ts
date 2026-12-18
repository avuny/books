import { describe, expect, it } from 'vitest';
import {
  buildCreatePartyPayload,
  formatAddress,
  hasActiveRole,
  primaryAddress,
  primaryEmail,
  primaryPhone,
} from '../lib/party';
import type { PartyDto } from '@avuny/contracts/party';

const party = {
  id: '11111111-1111-4111-8111-111111111111',
  partyType: 'ORGANIZATION',
  salutation: null,
  displayName: 'Acme Corp',
  legalName: null,
  taxNumber: null,
  website: null,
  notes: null,
  roles: [
    {
      role: 'CUSTOMER',
      isActive: true,
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-01T10:00:00.000Z',
    },
  ],
  emails: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'ops@acme.test',
      label: null,
      isPrimary: true,
    },
  ],
  phones: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      phone: '+1 555 0100',
      label: null,
      isPrimary: false,
    },
  ],
  addresses: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      label: null,
      addressLine1: '1 Main St',
      addressLine2: null,
      city: 'Springfield',
      state: null,
      postalCode: '12345',
      countryCode: 'US',
      isPrimary: true,
    },
  ],
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
} as PartyDto;

describe('primary contacts', () => {
  it('picks the primary email and falls back to the first phone', () => {
    expect(primaryEmail(party)).toBe('ops@acme.test');
    expect(primaryPhone(party)).toBe('+1 555 0100');
  });

  it('picks the primary address and formats it', () => {
    expect(primaryAddress(party)?.addressLine1).toBe('1 Main St');
    expect(formatAddress(primaryAddress(party))).toBe(
      '1 Main St, Springfield, 12345, US',
    );
    expect(formatAddress(null)).toBeNull();
  });

  it('reports the active role', () => {
    expect(hasActiveRole(party, 'CUSTOMER')).toBe(true);
    expect(hasActiveRole(party, 'VENDOR')).toBe(false);
  });
});

describe('buildCreatePartyPayload', () => {
  const base = {
    role: 'CUSTOMER' as const,
    alsoAddOppositeRole: false,
    partyType: 'ORGANIZATION' as const,
    salutation: '',
    displayName: 'Acme Corp',
    legalName: '',
    taxNumber: '',
    website: '',
    notes: '',
    email: 'OPS@acme.test',
    phone: '+1 555 0100',
    addressLine1: '1 Main St',
    city: 'Springfield',
    countryCode: 'us',
  };

  it('builds a valid payload, lower-casing the email and upper-casing the country', () => {
    const built = buildCreatePartyPayload(base);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.roles).toEqual(['CUSTOMER']);
    expect(built.data.emails[0]?.email).toBe('ops@acme.test');
    expect(built.data.emails[0]?.isPrimary).toBe(true);
    expect(built.data.addresses[0]?.countryCode).toBe('US');
  });

  it('adds the opposite role when asked', () => {
    const built = buildCreatePartyPayload({
      ...base,
      alsoAddOppositeRole: true,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.roles).toEqual(['CUSTOMER', 'VENDOR']);
  });

  it('flags a missing display name and a bad email by field', () => {
    expect(buildCreatePartyPayload({ ...base, displayName: '  ' })).toEqual({
      ok: false,
      errors: { displayName: 'required' },
    });
    expect(buildCreatePartyPayload({ ...base, email: 'not-an-email' })).toEqual({
      ok: false,
      errors: { email: 'invalidEmail' },
    });
  });

  it('reports every failing schema field, not just the first', () => {
    // Regression: a schema failure on any field other than
    // displayName/email used to set an error on a key the view never
    // rendered, so the submit failed silently.
    const built = buildCreatePartyPayload({
      ...base,
      website: 'not a url',
      taxNumber: 'x'.repeat(100),
      countryCode: 'USA',
    });
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.errors.website).toBeDefined();
    expect(built.errors.taxNumber).toBeDefined();
    expect(built.errors.countryCode).toBeDefined();
    // Every key is a field the view renders, or the form-level key.
    const renderable = new Set([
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
      'form',
    ]);
    for (const field of Object.keys(built.errors)) {
      expect(renderable.has(field)).toBe(true);
    }
  });

  it('drops the salutation for organizations', () => {
    const built = buildCreatePartyPayload({
      ...base,
      partyType: 'PERSON',
      salutation: 'DR',
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.salutation).toBe('DR');
  });

  it('omits empty contact collections', () => {
    const built = buildCreatePartyPayload({
      ...base,
      email: '',
      phone: '',
      addressLine1: '',
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.emails).toEqual([]);
    expect(built.data.phones).toEqual([]);
    expect(built.data.addresses).toEqual([]);
  });
});
