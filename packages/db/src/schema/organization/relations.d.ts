export declare const organizationsRelations: import("drizzle-orm").Relations<"organizations", {
    members: import("drizzle-orm").Many<"organization_users">;
    invitations: import("drizzle-orm").Many<"organization_invitations">;
    roles: import("drizzle-orm").Many<"roles">;
}>;
export declare const organizationUsersRelations: import("drizzle-orm").Relations<"organization_users", {
    organization: import("drizzle-orm").One<"organizations", true>;
    user: import("drizzle-orm").One<"users", true>;
    roleAssignments: import("drizzle-orm").Many<"organization_user_roles">;
}>;
export declare const organizationInvitationsRelations: import("drizzle-orm").Relations<"organization_invitations", {
    organization: import("drizzle-orm").One<"organizations", true>;
    role: import("drizzle-orm").One<"roles", false>;
    inviteeUser: import("drizzle-orm").One<"users", false>;
    inviter: import("drizzle-orm").One<"organization_users", true>;
    acceptedMember: import("drizzle-orm").One<"organization_users", false>;
}>;
//# sourceMappingURL=relations.d.ts.map