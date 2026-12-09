import { describe, expect, it } from 'vitest';
import {
  buildPartyListQuery,
  buildPartyOptionsQuery,
  normalizeParty,
  normalizePartyList,
  normalizePartyOptions,
  parseCreateParty,
} from '../party-api';

/** Payloads below are copied from the contract schemas
 * (`packages/contracts/src/party/schemas.ts`) and the shapes the
 * server handlers emit. No response fields are invented. */

const listItem = {
  id: '11111111-1111-4111-8111-111111111111',
  displayName: 'Acme Corp',
  partyType: 'ORGANIZATION',
  primaryEmail: 'ops@acme.test',
  primaryPhone: '+1 555 0100',
  roles: [{ role: 'CUSTOMER', isActive: true }],
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

describe('party list query', () => {
  it('always sends isActive explicitly', () => {
    expect(
      buildPartyListQuery({
        role: 'CUSTOMER',
        page: 1,
        pageSize: 20,
        search: undefined,
        isActive: true,
      }),
    ).toBe('role=CUSTOMER&page=1&pageSize=20&isActive=true');
    expect(
      buildPartyListQuery({
        role: 'VENDOR',
        page: 2,
        pageSize: 20,
        search: 'acme',
        isActive: false,
      }),
    ).toBe(
      'role=VENDOR&page=2&pageSize=20&isActive=false&search=acme',
    );
  });

  it('drops a blank search', () => {
    expect(
      buildPartyListQuery({
        role: 'CUSTOMER',
        page: 1,
        pageSize: 20,
        search: undefined,
        isActive: true,
      }),
    ).not.toContain('search');
  });

  it('builds the options query', () => {
    expect(buildPartyOptionsQuery()).toBe('');
    expect(buildPartyOptionsQuery('acme')).toBe('search=acme');
  });
});

describe('party response normalization', () => {
  it('keeps the list page and total', () => {
    const data = normalizePartyList({
      success: true,
      data: { items: [listItem], page: 1, pageSize: 20, total: 1 },
    });
    expect(data.total).toBe(1);
    expect(data.items[0]?.displayName).toBe('Acme Corp');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizePartyList({ success: true, data: { items: [] } }),
    ).toThrow();
    expect(() => normalizePartyList({ success: false })).toThrow();
  });

  it('keeps the party DTO with its contacts', () => {
    const party = normalizeParty({
      success: true,
      data: {
        id: '11111111-1111-4111-8111-111111111111',
        partyType: 'ORGANIZATION',
        salutation: null,
        displayName: 'Acme Corp',
        legalName: 'Acme Corp Ltd',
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
        emails: [],
        phones: [],
        addresses: [],
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-02T10:00:00.000Z',
      },
    });
    expect(party.displayName).toBe('Acme Corp');
    expect(party.roles[0]?.role).toBe('CUSTOMER');
  });

  it('keeps party options with their cursor', () => {
    const options = normalizePartyOptions({
      success: true,
      data: {
        items: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Acme Corp' }],
        nextCursor: null,
      },
    });
    expect(options.items).toHaveLength(1);
    expect(options.nextCursor).toBeNull();
  });
});

describe('create party validation', () => {
  it('accepts a minimal customer', () => {
    expect(
      parseCreateParty({
        roles: ['CUSTOMER'],
        partyType: 'ORGANIZATION',
        displayName: 'Acme Corp',
      }).success,
    ).toBe(true);
  });

  it('rejects an empty display name and duplicate roles', () => {
    expect(
      parseCreateParty({
        roles: ['CUSTOMER'],
        partyType: 'ORGANIZATION',
        displayName: '  ',
      }).success,
    ).toBe(false);
    expect(
      parseCreateParty({
        roles: ['CUSTOMER', 'CUSTOMER'],
        partyType: 'ORGANIZATION',
        displayName: 'Acme',
      }).success,
    ).toBe(false);
  });

  it('rejects a salutation on an organization', () => {
    expect(
      parseCreateParty({
        roles: ['CUSTOMER'],
        partyType: 'ORGANIZATION',
        salutation: 'MR',
        displayName: 'Acme',
      }).success,
    ).toBe(false);
  });
});
