import { relations } from "drizzle-orm"
import { organizationUsers, organizations, organizationInvitations } from "./organizations.js"
import {
  organizationPosPinThrottles,
  organizationUserPosCredentials,
} from "./pos-pin-credentials.js"

import { users } from "../user/users.js"
import { organizationUserRoles, roles } from "../access-control/role.js"

/* organizations */

export const organizationsRelations = relations(
  organizations,
  ({ one, many }) => ({
    members: many(organizationUsers),
    invitations: many(organizationInvitations),
    roles: many(roles),
  })
)

export const organizationUsersRelations = relations(
  organizationUsers,
  ({ one, many }) => ({
    organization: one(organizations, {
      fields: [organizationUsers.orgId],
      references: [organizations.id],
    }),
    user: one(users, {
      fields: [organizationUsers.userId],
      references: [users.id],
    }),
    roleAssignments: many(organizationUserRoles),
    posCredential: one(organizationUserPosCredentials, {
      fields: [organizationUsers.id],
      references: [organizationUserPosCredentials.orgUserId],
    }),
  })
)

export const organizationUserPosCredentialsRelations = relations(
  organizationUserPosCredentials,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [organizationUserPosCredentials.orgId],
      references: [organizations.id],
    }),
    member: one(organizationUsers, {
      fields: [organizationUserPosCredentials.orgUserId],
      references: [organizationUsers.id],
    }),
  })
)

export const organizationPosPinThrottlesRelations = relations(
  organizationPosPinThrottles,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [organizationPosPinThrottles.orgId],
      references: [organizations.id],
    }),
  })
)

export const organizationInvitationsRelations = relations(
  organizationInvitations,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [organizationInvitations.orgId],
      references: [organizations.id],
    }),
    role: one(roles, {
      fields: [organizationInvitations.roleId],
      references: [roles.id],
    }),
    inviteeUser: one(users, {
      fields: [organizationInvitations.inviteeUserId],
      references: [users.id],
    }),
    inviter: one(organizationUsers, {
      fields: [organizationInvitations.invitedBy],
      references: [organizationUsers.id],
    }),
    acceptedMember: one(organizationUsers, {
      fields: [organizationInvitations.acceptedOrgUserId],
      references: [organizationUsers.id],
    }),
  })
)