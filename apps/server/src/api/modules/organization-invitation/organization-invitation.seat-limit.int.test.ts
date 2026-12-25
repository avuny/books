import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, or } from "drizzle-orm"
import { ok } from "@avuny/utils"
import { organizationInvitations, organizationUsers, roles } from "@avuny/db"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"
import { createOrganizationInvitationRepository } from "./organization-invitation.repository.js"
import { createOrganizationInvitationService } from "./organization-invitation.service.js"
import {
  createOrganizationUserRepository,
  createOrganizationUserService,
} from "../organization-user/index.js"

/**
 * Seat-limit race (#2144): parallel invitation accepts (and creates) must not
 * exceed the plan's managed-user cap.
 *
 * The fix holds the per-org `org_members:` advisory lock across the seat count
 * and the write, inside one transaction. That only serializes when
 * transactions are real, so these tests run only when LOCAL_NEON_WS_PORT
 * points at the wsproxy service (CI sets it; see docs/TESTING.md). On the
 * Neon HTTP pass-through the lock cannot be held and the race is untestable.
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe.skipIf(!realTx)(
  "invitation seat limit under concurrency (#2144)",
  () => {
    let app: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      app = await createTestApp()
      db = (await import("../../db.js")).db
    })

    /** Invitation service on the real repositories, with a fixed seat cap. */
    const serviceWithCap = (maxManaged: number) => {
      const organizationUserService = createOrganizationUserService({
        repository: createOrganizationUserRepository({ db }),
      })
      return createOrganizationInvitationService({
        repo: createOrganizationInvitationRepository({ db }),
        organizationUserService,
        roleService: {
          getById: async () => ok({ data: { id: "role-1", name: "Member" } }),
          canGrantRoles: async () => ok({ data: null }),
          roleStatementsFingerprint: async () => null,
          assignRole: async () => {},
        } as never,
        permissions: { check: async () => true },
        activityLog: { log: async () => {} },
        limits: { getMax: async () => maxManaged },
        users: {
          findVerifiedByContact: async () => null,
          getVerifiedContacts: async () => null,
        },
        notifier: { send: async () => {} },
      })
    }

    const ownerMemberId = async (orgId: string, ownerId: string) => {
      const [row] = await db
        .select({ id: organizationUsers.id })
        .from(organizationUsers)
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.userId, ownerId)
          )
        )
      return row!.id
    }

    const seedPendingInvite = async (
      orgId: string,
      invitedBy: string,
      invitee: { id: string; identifier: string }
    ) => {
      const [row] = await db
        .insert(organizationInvitations)
        .values({
          orgId,
          identifier: invitee.identifier,
          roleId: null,
          inviteeUserId: invitee.id,
          tokenHash: `hash-${uniqueId()}`,
          status: "pending",
          invitedBy,
          expiresAt: new Date(Date.now() + 7 * 86_400_000),
        })
        .returning({ id: organizationInvitations.id })
      return row!.id
    }

    const activeManaged = async (orgId: string) =>
      (
        await db
          .select({ id: organizationUsers.id })
          .from(organizationUsers)
          .where(
            and(
              eq(organizationUsers.orgId, orgId),
              eq(organizationUsers.type, "managed"),
              eq(organizationUsers.isActive, true)
            )
          )
      ).length

    it("parallel accepts cannot exceed the seat cap: exactly one wins", async () => {
      const { owner, org } = await createUserWithOrganization(app.app)
      const invitedBy = await ownerMemberId(org.id, owner.id)
      const [a, b] = await Promise.all([
        createUser(app.app),
        createUser(app.app),
      ])
      const [inviteA, inviteB] = await Promise.all([
        seedPendingInvite(org.id, invitedBy, a),
        seedPendingInvite(org.id, invitedBy, b),
      ])

      // Cap of one managed seat, two pending invites racing to take it.
      const service = serviceWithCap(1)
      const results = await Promise.all([
        service.acceptMine(a.id, inviteA),
        service.acceptMine(b.id, inviteB),
      ])

      const winners = results.filter((r) => r.success)
      const losers = results.filter((r) => !r.success)
      expect(winners).toHaveLength(1)
      expect(losers).toHaveLength(1)
      expect(losers[0]).toMatchObject({
        error: "ORGANIZATION_INVITATION_LIMIT_REACHED",
      })
      expect(await activeManaged(org.id)).toBe(1)
    })

    it("accept at 1 active + this invite = 2/2 succeeds", async () => {
      const { owner, org } = await createUserWithOrganization(app.app)
      const invitedBy = await ownerMemberId(org.id, owner.id)
      const [a, b] = await Promise.all([
        createUser(app.app),
        createUser(app.app),
      ])
      const inviteA = await seedPendingInvite(org.id, invitedBy, a)
      const inviteB = await seedPendingInvite(org.id, invitedBy, b)

      const service = serviceWithCap(2)
      expect((await service.acceptMine(a.id, inviteA)).success).toBe(true)
      // One seat taken, this invite pending: it must not count against itself.
      expect((await service.acceptMine(b.id, inviteB)).success).toBe(true)
      expect(await activeManaged(org.id)).toBe(2)
    })

    it("parallel creates cannot exceed the seat cap: exactly one wins", async () => {
      const { owner, org } = await createUserWithOrganization(app.app)
      const service = serviceWithCap(1)
      // A real role row: organization_invitations.role_id is a foreign key.
      // System roles carry orgId null and are visible to every org (the role
      // repository's visibleTo rule); a fresh org has no custom role rows.
      const [role] = await db
        .select({ id: roles.id })
        .from(roles)
        .where(or(isNull(roles.orgId), eq(roles.orgId, org.id)))
        .limit(1)
      const roleId = role!.id

      const results = await Promise.all([
        service.create(owner.id, org.id, {
          identifier: `seat-a-${uniqueId()}@example.com`,
          roleId,
        }),
        service.create(owner.id, org.id, {
          identifier: `seat-b-${uniqueId()}@example.com`,
          roleId,
        }),
      ])

      const winners = results.filter((r) => r.success)
      const losers = results.filter((r) => !r.success)
      expect(winners).toHaveLength(1)
      expect(losers).toHaveLength(1)
      expect(losers[0]).toMatchObject({
        error: "ORGANIZATION_INVITATION_LIMIT_REACHED",
      })

      const pending = await db
        .select({ id: organizationInvitations.id })
        .from(organizationInvitations)
        .where(
          and(
            eq(organizationInvitations.orgId, org.id),
            eq(organizationInvitations.status, "pending")
          )
        )
      expect(pending).toHaveLength(1)
    })
  }
)
