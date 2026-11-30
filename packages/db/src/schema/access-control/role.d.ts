import { type PermissionAction, type PermissionResource } from "@avuny/contracts";
/** Permission statement effect. An explicit deny always beats any allow. */
export declare const permissionEffectEnum: import("drizzle-orm/pg-core").PgEnum<["allow", "deny"]>;
export type PermissionEffect = (typeof permissionEffectEnum.enumValues)[number];
/**
 * ROLES: a named bundle of permissions, like an AWS IAM role/policy.
 *
 * Two kinds, told apart by `org_id`:
 *  - org_id IS NULL     -> SYSTEM role shipped by the platform (e.g. "Administrator",
 *                          "Viewer", "Cashier"). Seeded by migration, read-only, visible
 *                          to every organization.
 *  - org_id = <org>     -> CUSTOM role created by that organization's owner
 *                          (gated by the plan feature `customRoles`).
 *
 * Real-world flow: the owner opens "Roles", starts from a system role or from scratch,
 * adds permission statements, then assigns the role to managed users. A role that is
 * still assigned cannot be deleted (RESTRICT) and must be unassigned first.
 */
export declare const roles: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "roles";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "roles";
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
            tableName: "roles";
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
            tableName: "roles";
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
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "roles";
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
        name: import("drizzle-orm/pg-core").PgColumn<{
            name: "name";
            tableName: "roles";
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
            tableName: "roles";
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
    };
    dialect: "pg";
}>;
/**
 * ROLE_PERMISSIONS: policy statements of a role: "ALLOW|DENY <action> on <resource> [<id>]".
 *
 * Examples (effect, action, resource, resource_id):
 *   allow  update  organization_user  *        -> may update any member
 *   allow  read    role               *        -> may view all roles
 *   allow  update  organization       8f3c..   -> may update only this organization
 *   deny   delete  *                  *        -> may never delete anything
 *
 * Rules (implemented in ./rbac.ts and PermissionChecker):
 *  - `resource` / `action` are any module / action of the registry in @avuny/contracts
 *    (modules/registry.ts), or '*' as the wildcard. They are plain text, typed from the
 *    registry, so adding, renaming or removing a module needs no migration: the
 *    (resource, action) pairing is validated by findInvalidStatement on the way in, and
 *    the seed (syncSystemRoles) deletes statements the registry no longer grants.
 *  - `resource_id` defaults to '*' (all records). A specific id narrows the statement to
 *    one record. It is text, so it can hold UUIDs or any other key.
 *  - Explicit DENY beats any ALLOW; no match = implicit deny.
 *
 * RLS note: this table has no org_id; its policy goes through `roles`.
 */
export declare const rolePermissions: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "role_permissions";
    schema: undefined;
    columns: {
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "role_permissions";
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
        roleId: import("drizzle-orm/pg-core").PgColumn<{
            name: "role_id";
            tableName: "role_permissions";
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
        effect: import("drizzle-orm/pg-core").PgColumn<{
            name: "effect";
            tableName: "role_permissions";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "allow" | "deny";
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["allow", "deny"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        resource: import("drizzle-orm/pg-core").PgColumn<{
            name: "resource";
            tableName: "role_permissions";
            dataType: "string";
            columnType: "PgText";
            data: PermissionResource | "*";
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
        }, {}, {
            $type: PermissionResource | "*";
        }>;
        action: import("drizzle-orm/pg-core").PgColumn<{
            name: "action";
            tableName: "role_permissions";
            dataType: "string";
            columnType: "PgText";
            data: "*" | PermissionAction;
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
        }, {}, {
            $type: "*" | PermissionAction;
        }>;
        resourceId: import("drizzle-orm/pg-core").PgColumn<{
            name: "resource_id";
            tableName: "role_permissions";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "role_permissions";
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
    };
    dialect: "pg";
}>;
/**
 * ORGANIZATION_USER_ROLES: which roles a MANAGED member holds (many-to-many).
 * The effective permissions of a member = union of all their roles' statements.
 * Roles are per membership, so the same user can be "Cashier" in one organization and
 * "Viewer" in another. Owners need no rows (implicit full access); portal users never
 * get rows.
 *
 * Integrity:
 *  - The composite FK (org_id, org_user_id) guarantees the assignment's org matches the
 *    membership's org.
 *  - Not expressible here (custom trigger): the member must be type 'managed', and the
 *    role must be a system role or belong to the same org.
 */
export declare const organizationUserRoles: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "organization_user_roles";
    schema: undefined;
    columns: {
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "organization_user_roles";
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
        orgUserId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_user_id";
            tableName: "organization_user_roles";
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
            tableName: "organization_user_roles";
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
        assignedByUserId: import("drizzle-orm/pg-core").PgColumn<{
            name: "assigned_by_user_id";
            tableName: "organization_user_roles";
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
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "organization_user_roles";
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
    };
    dialect: "pg";
}>;
export type Role = typeof roles.$inferSelect;
export type RolePermission = typeof rolePermissions.$inferSelect;
//# sourceMappingURL=role.d.ts.map