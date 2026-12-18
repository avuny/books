import { describe, expect, it } from 'vitest';
import { resolveOrgId } from '../resolve-org';
import type { MyOrganizationDto } from '../../features/organization-module/types';

/** Real DTO shape from @avuny/contracts/organization-user — no fields invented. */
const org = (orgId: string, name: string): MyOrganizationDto => ({
  membershipId: `membership-${orgId}`,
  orgId,
  code: `ORG-${orgId}`,
  name,
  orgStatus: 'active',
  lastAccessedAt: null,
});

describe('resolveOrgId', () => {
  it('returns null when the user has no organizations', () => {
    expect(resolveOrgId([], null)).toBeNull();
    expect(resolveOrgId([], 'some-org')).toBeNull();
  });

  it('defaults to the first organization (most recently accessed first)', () => {
    const orgs = [org('org-a', 'A'), org('org-b', 'B')];
    expect(resolveOrgId(orgs, null)).toBe('org-a');
  });

  it('keeps an explicit selection while it is still in the list', () => {
    const orgs = [org('org-a', 'A'), org('org-b', 'B')];
    expect(resolveOrgId(orgs, 'org-b')).toBe('org-b');
  });

  it('falls back to the first organization when the selection left the list', () => {
    const orgs = [org('org-a', 'A'), org('org-b', 'B')];
    expect(resolveOrgId(orgs, 'org-gone')).toBe('org-a');
  });
});
