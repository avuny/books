import { describe, expect, it } from 'vitest';
import { normalizeMyOrganizations } from '../orgs-api';

/**
 * Fixture rows follow `MyOrganizationDtoSchema`
 * (`packages/contracts/src/organization-user/schemas.ts`): UUID ids, org
 * code/name, org status, nullable last-accessed timestamp.
 */
describe('normalizeMyOrganizations', () => {
  it('accepts the success envelope and keeps server order', () => {
    const orgs = normalizeMyOrganizations({
      success: true,
      data: {
        items: [
          {
            membershipId: '11111111-1111-4111-8111-111111111111',
            orgId: '22222222-2222-4222-8222-222222222222',
            code: 'acme',
            name: 'Acme Ltd',
            orgStatus: 'active',
            lastAccessedAt: '2026-12-01T08:00:00.000Z',
          },
          {
            membershipId: '33333333-3333-4333-8333-333333333333',
            orgId: '44444444-4444-4444-8444-444444444444',
            code: 'globex',
            name: 'Globex',
            orgStatus: 'active',
            lastAccessedAt: null,
          },
        ],
      },
    });
    expect(orgs).toHaveLength(2);
    expect(orgs[0]).toMatchObject({ code: 'acme', name: 'Acme Ltd' });
    expect(orgs[1]?.lastAccessedAt).toBeNull();
  });

  it('accepts an empty org list', () => {
    expect(
      normalizeMyOrganizations({ success: true, data: { items: [] } }),
    ).toEqual([]);
  });

  it('rejects a body without the success envelope or with a bad row', () => {
    expect(() =>
      normalizeMyOrganizations({ items: [] }),
    ).toThrow();
    expect(() =>
      normalizeMyOrganizations({
        success: true,
        data: {
          items: [
            {
              membershipId: 'not-a-uuid',
              orgId: '22222222-2222-4222-8222-222222222222',
              code: 'acme',
              name: 'Acme Ltd',
              orgStatus: 'active',
              lastAccessedAt: null,
            },
          ],
        },
      }),
    ).toThrow();
    expect(() =>
      normalizeMyOrganizations({
        success: true,
        data: {
          items: [
            {
              membershipId: '11111111-1111-4111-8111-111111111111',
              orgId: '22222222-2222-4222-8222-222222222222',
              code: 'acme',
              name: 'Acme Ltd',
              orgStatus: 'deleted',
              lastAccessedAt: null,
            },
          ],
        },
      }),
    ).toThrow();
  });
});
