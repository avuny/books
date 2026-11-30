import { z } from "@avuny/zod";
export declare const PermissionEffectSchema: z.ZodEnum<{
    allow: "allow";
    deny: "deny";
}>;
export declare const PermissionStatementSchema: z.ZodObject<{
    effect: z.ZodDefault<z.ZodEnum<{
        allow: "allow";
        deny: "deny";
    }>>;
    resource: z.ZodString;
    action: z.ZodString;
    resourceId: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export type PermissionStatementDto = z.infer<typeof PermissionStatementSchema>;
export declare const PermissionCatalogResponseSchema: z.ZodObject<{
    resources: z.ZodArray<z.ZodObject<{
        resource: z.ZodString;
        actions: z.ZodArray<z.ZodString>;
        scopable: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PermissionCatalogResponse = z.infer<typeof PermissionCatalogResponseSchema>;
export declare const CreateRoleSchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    permissions: z.ZodArray<z.ZodObject<{
        effect: z.ZodDefault<z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type CreateRoleInput = z.infer<typeof CreateRoleSchema>;
/** `permissions`, when sent, REPLACES the whole set of statements. */
export declare const UpdateRoleSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    permissions: z.ZodOptional<z.ZodArray<z.ZodObject<{
        effect: z.ZodDefault<z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>;
export declare const RoleDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodNullable<z.ZodString>;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    isSystem: z.ZodBoolean;
    memberCount: z.ZodNumber;
    permissions: z.ZodArray<z.ZodObject<{
        effect: z.ZodDefault<z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type RoleDto = z.infer<typeof RoleDtoSchema>;
export declare const RoleListItemDtoSchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    id: z.ZodString;
    orgId: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    isSystem: z.ZodBoolean;
    memberCount: z.ZodNumber;
    permissionCount: z.ZodNumber;
}, z.core.$strip>;
export type RoleListItemDto = z.infer<typeof RoleListItemDtoSchema>;
export declare const RoleOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    scope: z.ZodDefault<z.ZodEnum<{
        all: "all";
        custom: "custom";
        system: "system";
    }>>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type RoleOffsetListQuery = z.infer<typeof RoleOffsetListQuerySchema>;
export declare const RoleOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        id: z.ZodString;
        orgId: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        isSystem: z.ZodBoolean;
        memberCount: z.ZodNumber;
        permissionCount: z.ZodNumber;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type RoleOffsetListResponse = z.infer<typeof RoleOffsetListResponseSchema>;
export declare const DeleteRoleResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
/** Replaces the member's roles with exactly this set. */
export declare const SetMemberRolesSchema: z.ZodObject<{
    roleIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type SetMemberRolesInput = z.infer<typeof SetMemberRolesSchema>;
export declare const MemberRolesDtoSchema: z.ZodObject<{
    memberId: z.ZodString;
    roles: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        isSystem: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type MemberRolesDto = z.infer<typeof MemberRolesDtoSchema>;
export declare const MyPermissionsDtoSchema: z.ZodObject<{
    isOwner: z.ZodBoolean;
    statements: z.ZodArray<z.ZodObject<{
        effect: z.ZodDefault<z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type MyPermissionsDto = z.infer<typeof MyPermissionsDtoSchema>;
export declare const roleOptionCursorSchema: z.ZodObject<{
    custom: z.ZodBoolean;
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type RoleOptionCursor = z.infer<typeof roleOptionCursorSchema>;
//# sourceMappingURL=schemas.d.ts.map