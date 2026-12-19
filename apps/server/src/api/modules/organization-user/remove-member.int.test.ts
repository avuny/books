import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  ORG_USER_AUDIT_EVENTS,
  OrganizationUserErrorCode as Code,
  parsePermissionKey,
  type OrganizationUserDto,
  type PermissionKey,
} from "@avuny/contracts"
import {
  organizationActivityLogs,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestUser,
} from "../../test-support/index.js"

/**
 * Removal is soft (#1629, owner decision 7856146525): access stops, the row and its history stay.
 * These run against the real database because the parts that matter are the ones a stub cannot
 * show: the foreign key on `removed_by`, the partial unique indexes that let a removed person be
 * added again, and the role rows that have to disappear inside the same transaction.
 */
describe("remove a member from an organization (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  const base = (orgId: string) => `/organization-users/organizations/${orgId}/members`

  /** A signed-in managed member whose only permissions are the given keys. */
  async function memberWithPermissions(
    orgId: string,
    keys: PermissionKey[]
  ): Promise<{ user: TestUser; membershipId: string }> {
    const user = await createUser(t.app)
    const [member] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db.insert(roles).values({ orgId, name: `Test ${uniqueId()}` }).returning()
    if (keys.length) {
      await db.insert(rolePermissions).values(
        keys.map((key) => ({
          roleId: role!.id,
          effect: "allow" as const,
          ...parsePermissionKey(key),
        })) as never
      )
    }
    await db
      .insert(organizationUserRoles)
      .values({ orgId, orgUserId: member!.id, roleId: role!.id })
    return { user, membershipId: member!.id }
  }

  it("removes a member, attributes the removal to the actor's MEMBERSHIP, and keeps the row", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const target = await memberWithPermissions(org.id, ["read:organization-user"])

    const removed = expectOk(
      await owner.api.delete<OrganizationUserDto>(`${base(org.id)}/${target.membershipId}`),
      200
    )
    expect(removed.isActive).toBe(false)
    expect(removed.removedAt).not.toBeNull()

    // The actor's membership id, not their users.id: the column is a foreign key to
    // organization_users(id), and the two ids differ.
    const [ownerMembership] = await db
      .select()
      .from(organizationUsers)
      .where(and(eq(organizationUsers.orgId, org.id), eq(organizationUsers.userId, owner.id)))
    expect(ownerMembership).toBeDefined()
    expect(ownerMembership!.id).not.toBe(owner.id)

    const [row] = await db
      .select()
      .from(organizationUsers)
      .where(eq(organizationUsers.id, target.membershipId))
    expect(row).toBeDefined()
    expect(row!.isActive).toBe(false)
    expect(row!.isPosPinEligible).toBe(false)
    expect(row!.removedAt).not.toBeNull()
    expect(row!.removedBy).toBe(ownerMembership!.id)

    // Access is gone: every role assignment of the removed member.
    const heldRoles = await db
      .select()
      .from(organizationUserRoles)
      .where(eq(organizationUserRoles.orgUserId, target.membershipId))
    expect(heldRoles).toEqual([])

    // The audit row names the member and what they could do before removal.
    const audit = await db
      .select()
      .from(organizationActivityLogs)
      .where(
        and(
          eq(organizationActivityLogs.orgId, org.id),
          eq(organizationActivityLogs.resourceId, target.membershipId)
        )
      )
    const removal = audit.filter((a) => a.action === ORG_USER_AUDIT_EVENTS.REMOVED)
    expect(removal).toHaveLength(1)
    expect(removal[0]!.actorId).toBe(owner.id)
    expect((removal[0]!.metadata as { removedRoleIds?: string[] }).removedRoleIds).toHaveLength(1)
  })

  it("is idempotent: a second removal writes no second audit row", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const target = await memberWithPermissions(org.id, ["read:organization-user"])

    expectOk(await owner.api.delete(`${base(org.id)}/${target.membershipId}`), 200)
    expectOk(await owner.api.delete(`${base(org.id)}/${target.membershipId}`), 200)

    const audit = await db
      .select()
      .from(organizationActivityLogs)
      .where(
        and(
          eq(organizationActivityLogs.orgId, org.id),
          eq(organizationActivityLogs.resourceId, target.membershipId)
        )
      )
    expect(audit.filter((a) => a.action === ORG_USER_AUDIT_EVENTS.REMOVED)).toHaveLength(1)
  })

  it("attributes a rejoined actor's removal to their CURRENT membership, not the historical one", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const rejoin = await memberWithPermissions(org.id, ["read:organization-user"])
    const victim = await memberWithPermissions(org.id, ["read:organization-user"])

    // Remove the actor's first membership, then bring them back as a second live row: the
    // partial unique indexes allow exactly this, and it is what makes "which row" a real question.
    expectOk(await owner.api.delete(`${base(org.id)}/${rejoin.membershipId}`), 200)
    const [again] = await db
      .insert(organizationUsers)
      .values({ orgId: org.id, userId: rejoin.user.id, type: "managed", username: `r${uniqueId()}` })
      .returning()
    const [role] = await db.insert(roles).values({ orgId: org.id, name: `Test ${uniqueId()}` }).returning()
    await db.insert(rolePermissions).values(
      [{ roleId: role!.id, effect: "allow" as const, ...parsePermissionKey("remove:organization-user") }] as never
    )
    await db
      .insert(organizationUserRoles)
      .values({ orgId: org.id, orgUserId: again!.id, roleId: role!.id })

    expectOk(await rejoin.user.api.delete(`${base(org.id)}/${victim.membershipId}`), 200)

    const [victimRow] = await db
      .select()
      .from(organizationUsers)
      .where(eq(organizationUsers.id, victim.membershipId))
    expect(victimRow!.removedBy).toBe(again!.id)

    // The historical row is untouched: still removed, still attributed to whoever removed it.
    const [historical] = await db
      .select()
      .from(organizationUsers)
      .where(eq(organizationUsers.id, rejoin.membershipId))
    expect(historical!.removedAt).not.toBeNull()
    expect(historical!.removedBy).not.toBe(again!.id)
    expect(historical!.removedBy).not.toBeNull()
  })

  it("lets the same person be added back with the same username after removal", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const target = await memberWithPermissions(org.id, ["read:organization-user"])

    const [before] = await db
      .select()
      .from(organizationUsers)
      .where(eq(organizationUsers.id, target.membershipId))

    expectOk(await owner.api.delete(`${base(org.id)}/${target.membershipId}`), 200)

    // Both unique indexes are partial on `removed_at is null`, so the live row can come back
    // with the same user and the same username. A full index would reject this.
    const [again] = await db
      .insert(organizationUsers)
      .values({
        orgId: org.id,
        userId: before!.userId,
        type: "managed",
        username: before!.username,
      })
      .returning()
    expect(again).toBeDefined()
    expect(again!.id).not.toBe(target.membershipId)
  })

  it("refuses the owner, refuses self-removal, and refuses without the permission", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const other = await memberWithPermissions(org.id, ["remove:organization-user"])
    const powerless = await memberWithPermissions(org.id, ["read:organization-user"])

    const [ownerMembership] = await db
      .select()
      .from(organizationUsers)
      .where(and(eq(organizationUsers.orgId, org.id), eq(organizationUsers.userId, owner.id)))

    // A permitted member cannot remove the owner.
    expectFailure(
      await other.user.api.delete(`${base(org.id)}/${ownerMembership!.id}`),
      409,
      Code.ORGANIZATION_USER_OWNER_PROTECTED
    )
    // Nor themselves.
    expectFailure(
      await other.user.api.delete(`${base(org.id)}/${other.membershipId}`),
      409,
      Code.ORGANIZATION_USER_SELF_ACTION_NOT_ALLOWED
    )
    // A member without the permission cannot remove anyone.
    expectFailure(
      await powerless.user.api.delete(`${base(org.id)}/${other.membershipId}`),
      403,
      Code.ORGANIZATION_USER_FORBIDDEN
    )
  })
})
