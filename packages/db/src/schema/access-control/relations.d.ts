export declare const rolesRelations: import("drizzle-orm").Relations<"roles", {
    organization: import("drizzle-orm").One<"organizations", false>;
    permissions: import("drizzle-orm").Many<"role_permissions">;
    assignments: import("drizzle-orm").Many<"organization_user_roles">;
}>;
export declare const rolePermissionsRelations: import("drizzle-orm").Relations<"role_permissions", {
    role: import("drizzle-orm").One<"roles", true>;
}>;
export declare const organizationUserRolesRelations: import("drizzle-orm").Relations<"organization_user_roles", {
    member: import("drizzle-orm").One<"organization_users", true>;
    role: import("drizzle-orm").One<"roles", true>;
    assignedBy: import("drizzle-orm").One<"users", false>;
}>;
//# sourceMappingURL=relations.d.ts.map