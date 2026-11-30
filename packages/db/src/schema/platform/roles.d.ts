/**
 * Permission key shape: `<action>:<resource>`, action snake_case, resource kebab-case
 * (for example `publish:platform-plan`, `export:platform-audit`). The closed list lives
 * in the `PLATFORM_MODULES` registry in @avuny/contracts (A1-03); the column stays plain
 * text so a registry change needs no migration, same idea as the tenant registry.
 */
export declare const PLATFORM_PERMISSION_KEY_PATTERN = "^[a-z][a-z0-9_]*:[a-z][a-z0-9-]*$";
/**
 * PLATFORM_ROLES: a named bundle of platform permissions (PLATFORM-ADMIN-SPEC 3.3).
 * Built-in roles (super_admin, catalog_manager, billing_admin, support, viewer) are
 * seeded from the registry and can be viewed and cloned, not edited (PA-R5).
 */
export declare const platformRoles: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "platform_roles";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "platform_roles";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "platform_roles";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "platform_roles";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        key: import("drizzle-orm/pg-core").PgColumn<{
            name: "key";
            tableName: "platform_roles";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        name: import("drizzle-orm/pg-core").PgColumn<{
            name: "name";
            tableName: "platform_roles";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        description: import("drizzle-orm/pg-core").PgColumn<{
            name: "description";
            tableName: "platform_roles";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        isBuiltin: import("drizzle-orm/pg-core").PgColumn<{
            name: "is_builtin";
            tableName: "platform_roles";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type PlatformRoleRow = typeof platformRoles.$inferSelect;
export type NewPlatformRoleRow = typeof platformRoles.$inferInsert;
/**
 * PLATFORM_ROLE_PERMISSIONS: the permission keys a role grants. PA-R1 (only registry
 * keys) is enforced app-side against PLATFORM_MODULES; PA-R2 anti-escalation in the
 * service. Cascade: deleting a role drops its grants.
 */
export declare const platformRolePermissions: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "platform_role_permissions";
    schema: undefined;
    columns: {
        roleId: import("drizzle-orm/pg-core").PgColumn<{
            name: "role_id";
            tableName: "platform_role_permissions";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        permissionKey: import("drizzle-orm/pg-core").PgColumn<{
            name: "permission_key";
            tableName: "platform_role_permissions";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type PlatformRolePermission = typeof platformRolePermissions.$inferSelect;
export type NewPlatformRolePermission = typeof platformRolePermissions.$inferInsert;
/**
 * PLATFORM_ADMIN_ROLES: an admin can hold several roles; effective permissions are
 * the union (PLATFORM-ADMIN-SPEC 3.1).
 */
export declare const platformAdminRoles: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "platform_admin_roles";
    schema: undefined;
    columns: {
        adminId: import("drizzle-orm/pg-core").PgColumn<{
            name: "admin_id";
            tableName: "platform_admin_roles";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        roleId: import("drizzle-orm/pg-core").PgColumn<{
            name: "role_id";
            tableName: "platform_admin_roles";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        grantedBy: import("drizzle-orm/pg-core").PgColumn<{
            name: "granted_by";
            tableName: "platform_admin_roles";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type PlatformAdminRole = typeof platformAdminRoles.$inferSelect;
export type NewPlatformAdminRole = typeof platformAdminRoles.$inferInsert;
//# sourceMappingURL=roles.d.ts.map