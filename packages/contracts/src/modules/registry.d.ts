import type { ProductModuleKey } from "./product-modules.js";
/**
 * THE registry of modules and actions. Add, rename or remove a module or action HERE;
 * every other list is derived from this file:
 *
 *   permissions   role/permission-catalog.ts  PERMISSION_CATALOG, PermissionKey, column types
 *   activity log  activity-log/constants.ts   ActivityLogAction, ACTIVITY_LOG_ACTIONS
 *   sidebar       sidebar/constants.ts        SIDEBAR_TREE, SidebarOptionName, labels, column types, seed
 *
 * A module (key = snake_case resource) lists its actions. One action feeds both facets:
 *   permission: true   a role can be granted `<action>:<module>`  (`deactivate:organization-user`)
 *   event: "name"      logged as `<module>.<name>`                (`organization_user.deactivated`)
 * They are independent: `read` is grantable but never logged; `join` is logged but cannot be
 * granted. Event names are explicit because audit rows keep them forever.
 *
 * Running the seed makes the database match this file; there is no migration to write:
 *   - sidebar tables and role_permissions store these names as plain text (typed from here),
 *     so an added, renamed or removed module/heading is inserted, updated or deleted by the seed;
 *   - labels are not stored at all, they are read from here at request time;
 *   - removing or renaming a module or action deletes its grants from EVERY role (custom ones
 *     too) at the next seed. Audit rows are append-only history and keep their old action
 *     strings, so never remove or rename an event that has shipped.
 */
export declare const LOCALES: readonly ["en", "ar"];
export type Locale = (typeof LOCALES)[number];
export type Localized = Record<Locale, string>;
/** Sidebar headings. Their order is the order of the sidebar. */
export declare const SIDEBAR_GROUPS: {
    readonly users: {
        readonly icon: "users";
        readonly label: {
            readonly en: "Users";
            readonly ar: "المستخدمون";
        };
    };
    readonly sales: {
        readonly icon: "badge-percent";
        readonly label: {
            readonly en: "Sales";
            readonly ar: "المبيعات";
        };
    };
    readonly crm: {
        readonly icon: "handshake";
        readonly label: {
            readonly en: "CRM";
            readonly ar: "إدارة العملاء";
        };
    };
    readonly purchases: {
        readonly icon: "shopping-cart";
        readonly label: {
            readonly en: "Purchases";
            readonly ar: "المشتريات";
        };
    };
    readonly inventory: {
        readonly icon: "boxes";
        readonly label: {
            readonly en: "Inventory";
            readonly ar: "المخزون";
        };
    };
    readonly accounting: {
        readonly icon: "calculator";
        readonly label: {
            readonly en: "Accounting";
            readonly ar: "المحاسبة";
        };
    };
};
export type SidebarGroup = keyof typeof SIDEBAR_GROUPS;
export interface ActionSpec {
    /** A role can be granted this action on the module. */
    permission?: true;
    /** Activity-log event name; logged as `<module>.<event>`. Omit if never logged. */
    event?: string;
}
export interface SidebarSpec {
    group: SidebarGroup;
    label: Localized;
    /** Icon key understood by the web app (lucide names). */
    icon: string;
    /** Org-relative path; the web app prefixes it with the active organization. */
    path: string;
}
export interface ModuleSpec {
    /** The product module this registry module belongs to (SPEC 2.4, S1-01). */
    product: ProductModuleKey;
    actions: Readonly<Record<string, ActionSpec>>;
    /** Having one puts the module in the sidebar (order: group order, then order in MODULES). */
    sidebar?: SidebarSpec;
    /** Permission statements may be narrowed to one record through `resource_id`. */
    scopable?: boolean;
}
export declare const MODULES: {
    readonly organization: {
        readonly product: "core";
        readonly actions: {
            readonly create: {
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
            readonly transfer_ownership: {
                readonly event: "ownership_transferred";
            };
        };
    };
    readonly entitlement: {
        readonly product: "core";
        readonly actions: {
            readonly recomputed: {
                readonly event: "recomputed";
            };
            readonly module_enabled: {
                readonly event: "module_enabled";
            };
            readonly module_disabled: {
                readonly event: "module_disabled";
            };
        };
    };
    readonly role: {
        readonly product: "core";
        readonly sidebar: {
            readonly group: "users";
            readonly icon: "shield-check";
            readonly path: "/roles";
            readonly label: {
                readonly en: "Roles";
                readonly ar: "الأدوار";
            };
        };
        readonly actions: {
            readonly assign: {
                readonly permission: true;
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly organization_user: {
        readonly product: "core";
        readonly sidebar: {
            readonly group: "users";
            readonly icon: "users-round";
            readonly path: "/users";
            readonly label: {
                readonly en: "Members";
                readonly ar: "أعضاء المنظمة";
            };
        };
        readonly actions: {
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
            };
            readonly deactivate: {
                readonly permission: true;
                readonly event: "deactivated";
            };
            readonly reactivate: {
                readonly event: "reactivated";
            };
            readonly join: {
                readonly event: "joined";
            };
            readonly change_username: {
                readonly event: "username_changed";
            };
            readonly change_roles: {
                readonly event: "roles_changed";
            };
        };
    };
    readonly organization_invitation: {
        readonly product: "core";
        readonly sidebar: {
            readonly group: "users";
            readonly icon: "mail";
            readonly path: "/invitations";
            readonly label: {
                readonly en: "Organization invitations";
                readonly ar: "دعوات المنظمة";
            };
        };
        readonly actions: {
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
            };
            readonly resend: {
                readonly event: "resent";
            };
            readonly revoke: {
                readonly event: "revoked";
            };
            readonly accept: {
                readonly event: "accepted";
            };
            readonly decline: {
                readonly event: "declined";
            };
        };
    };
    readonly activity_log: {
        readonly product: "core";
        readonly actions: {
            readonly read: {
                readonly permission: true;
            };
        };
    };
    readonly customer: {
        readonly product: "sales";
        readonly sidebar: {
            readonly group: "sales";
            readonly icon: "contact";
            readonly path: "/customers";
            readonly label: {
                readonly en: "Customers";
                readonly ar: "العملاء";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deactivated";
            };
            readonly reactivate: {
                readonly event: "reactivated";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
        };
        readonly scopable: false;
    };
    readonly lead: {
        readonly product: "crm";
        readonly sidebar: {
            readonly group: "crm";
            readonly icon: "user-plus";
            readonly path: "/crm/leads";
            readonly label: {
                readonly en: "Leads";
                readonly ar: "العملاء المحتملون";
            };
        };
        readonly actions: {
            readonly list: {
                readonly permission: true;
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
            readonly qualify: {
                readonly permission: true;
                readonly event: "qualified";
            };
            readonly convert: {
                readonly permission: true;
                readonly event: "converted";
            };
            readonly disqualify: {
                readonly event: "disqualified";
            };
            readonly reopen: {
                readonly event: "reopened";
            };
        };
    };
    readonly opportunity: {
        readonly product: "crm";
        readonly sidebar: {
            readonly group: "crm";
            readonly icon: "target";
            readonly path: "/crm/opportunities";
            readonly label: {
                readonly en: "Deals";
                readonly ar: "الصفقات";
            };
        };
        readonly actions: {
            readonly list: {
                readonly permission: true;
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
            readonly win: {
                readonly permission: true;
                readonly event: "won";
            };
            readonly lose: {
                readonly permission: true;
                readonly event: "lost";
            };
            readonly advance: {
                readonly event: "advanced";
            };
            readonly reopen: {
                readonly event: "reopened";
            };
        };
    };
    readonly vendor: {
        readonly product: "purchasing";
        readonly sidebar: {
            readonly group: "purchases";
            readonly icon: "truck";
            readonly path: "/vendors";
            readonly label: {
                readonly en: "Vendors";
                readonly ar: "الموردون";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deactivated";
            };
            readonly reactivate: {
                readonly event: "reactivated";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
        };
        readonly scopable: false;
    };
    readonly purchase_order: {
        readonly product: "purchasing";
        readonly sidebar: {
            readonly group: "purchases";
            readonly icon: "clipboard-list";
            readonly path: "/purchase-orders";
            readonly label: {
                readonly en: "Purchase orders";
                readonly ar: "أوامر الشراء";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly confirm: {
                readonly permission: true;
                readonly event: "confirmed";
            };
            readonly close: {
                readonly permission: true;
                readonly event: "closed";
            };
            readonly cancel: {
                readonly permission: true;
                readonly event: "cancelled";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly sales_order: {
        readonly product: "sales";
        readonly sidebar: {
            readonly group: "sales";
            readonly icon: "clipboard-check";
            readonly path: "/sales-orders";
            readonly label: {
                readonly en: "Sales orders";
                readonly ar: "أوامر البيع";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly confirm: {
                readonly permission: true;
                readonly event: "confirmed";
            };
            readonly close: {
                readonly permission: true;
                readonly event: "closed";
            };
            readonly cancel: {
                readonly permission: true;
                readonly event: "cancelled";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly purchase_shipment: {
        readonly product: "purchasing";
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly purchase_receipt: {
        readonly product: "purchasing";
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly supplier_credit_note: {
        readonly product: "purchasing";
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly purchase_return: {
        readonly product: "purchasing";
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly sales_delivery: {
        readonly product: "sales";
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly sales_invoice: {
        readonly product: "sales";
        readonly sidebar: {
            readonly group: "sales";
            readonly icon: "file-text";
            readonly path: "/sales-invoices";
            readonly label: {
                readonly en: "Sales invoices";
                readonly ar: "فواتير المبيعات";
            };
        };
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly sales_credit_note: {
        readonly product: "sales";
        readonly sidebar: {
            readonly group: "sales";
            readonly icon: "file-text";
            readonly path: "/sales-credit-notes";
            readonly label: {
                readonly en: "Credit notes";
                readonly ar: "إشعارات الدائن";
            };
        };
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly customer_payment: {
        readonly product: "sales";
        readonly sidebar: {
            readonly group: "sales";
            readonly icon: "badge-dollar-sign";
            readonly path: "/customer-payments";
            readonly label: {
                readonly en: "Customer payments";
                readonly ar: "مدفوعات العملاء";
            };
        };
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly vendor_bill: {
        readonly product: "purchasing";
        readonly sidebar: {
            readonly group: "purchases";
            readonly icon: "file-text";
            readonly path: "/vendor-bills";
            readonly label: {
                readonly en: "Vendor bills";
                readonly ar: "فواتير الموردين";
            };
        };
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly vendor_payment: {
        readonly product: "purchasing";
        readonly sidebar: {
            readonly group: "purchases";
            readonly icon: "badge-dollar-sign";
            readonly path: "/vendor-payments";
            readonly label: {
                readonly en: "Vendor payments";
                readonly ar: "مدفوعات الموردين";
            };
        };
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly payment_term: {
        readonly product: "purchasing";
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly item: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "package";
            readonly path: "/items";
            readonly label: {
                readonly en: "Items";
                readonly ar: "الأصناف";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly item_category: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "tags";
            readonly path: "/item-categories";
            readonly label: {
                readonly en: "Item categories";
                readonly ar: "فئات الأصناف";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly unit: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "ruler";
            readonly path: "/units";
            readonly label: {
                readonly en: "Units";
                readonly ar: "الوحدات";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly deactivate: {
                readonly permission: true;
                readonly event: "deactivated";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly unit_collection: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "layers";
            readonly path: "/unit-collections";
            readonly label: {
                readonly en: "Unit collections";
                readonly ar: "مجموعات الوحدات";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly warehouse: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "warehouse";
            readonly path: "/warehouses";
            readonly label: {
                readonly en: "Warehouses";
                readonly ar: "المستودعات";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly deactivate: {
                readonly permission: true;
                readonly event: "deactivated";
            };
            readonly reactivate: {
                readonly event: "reactivated";
            };
            readonly set_default: {
                readonly event: "default_changed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly warehouse_location: {
        readonly product: "inventory";
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly bulk_create: {
                readonly event: "bulk_created";
            };
            readonly move: {
                readonly permission: true;
                readonly event: "moved";
            };
            readonly block: {
                readonly permission: true;
                readonly event: "blocked";
            };
            readonly unblock: {
                readonly event: "unblocked";
            };
            readonly deactivate: {
                readonly permission: true;
                readonly event: "deactivated";
            };
            readonly reactivate: {
                readonly event: "reactivated";
            };
            readonly change_barcode: {
                readonly permission: true;
                readonly event: "barcode_changed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly batch: {
        readonly product: "inventory_advanced";
        readonly actions: {
            readonly change_status: {
                readonly permission: true;
                readonly event: "status_changed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly stock_movement: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "arrow-left-right";
            readonly path: "/stock-movements";
            readonly label: {
                readonly en: "Stock movements";
                readonly ar: "حركات المخزون";
            };
        };
        readonly actions: {
            readonly post: {
                readonly permission: true;
                readonly event: "posted";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly assembly_cost_type: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "hammer";
            readonly path: "/assembly-cost-types";
            readonly label: {
                readonly en: "Assembly cost types";
                readonly ar: "أنواع تكلفة التجميع";
            };
        };
        readonly actions: {
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly bill_of_materials: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "list-tree";
            readonly path: "/boms";
            readonly label: {
                readonly en: "Bills of materials";
                readonly ar: "قوائم المواد";
            };
        };
        readonly actions: {
            readonly activate: {
                readonly event: "activated";
            };
            readonly deactivate: {
                readonly event: "deactivated";
            };
            readonly set_default: {
                readonly event: "default_set";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly inventory_adjustment: {
        readonly product: "inventory";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "sliders";
            readonly path: "/inventory-adjustments";
            readonly label: {
                readonly en: "Inventory adjustments";
                readonly ar: "تسويات المخزون";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly confirm: {
                readonly permission: true;
                readonly event: "confirmed";
            };
            readonly cancel: {
                readonly permission: true;
                readonly event: "cancelled";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly inventory_transfer: {
        readonly product: "inventory_advanced";
        readonly sidebar: {
            readonly group: "inventory";
            readonly icon: "truck";
            readonly path: "/inventory-transfers";
            readonly label: {
                readonly en: "Inventory transfers";
                readonly ar: "تحويلات المخزون";
            };
        };
        readonly actions: {
            readonly dispatch: {
                readonly permission: true;
                readonly event: "dispatched";
            };
            readonly receive: {
                readonly permission: true;
                readonly event: "received";
            };
            readonly return: {
                readonly permission: true;
                readonly event: "returned";
            };
            readonly close_short: {
                readonly permission: true;
                readonly event: "closed_short";
            };
            readonly cancel: {
                readonly permission: true;
                readonly event: "cancelled";
            };
            readonly reverse: {
                readonly permission: true;
                readonly event: "reversed";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "deleted";
            };
        };
    };
    readonly accounting: {
        readonly product: "accounting";
        readonly sidebar: {
            readonly group: "accounting";
            readonly icon: "book-open";
            readonly path: "/accounting";
            readonly label: {
                readonly en: "Accounting";
                readonly ar: "المحاسبة";
            };
        };
        readonly actions: {
            readonly import: {
                readonly permission: true;
                readonly event: "imported";
            };
            readonly export: {
                readonly permission: true;
                readonly event: "exported";
            };
            readonly create: {
                readonly permission: true;
                readonly event: "account_created";
            };
            readonly read: {
                readonly permission: true;
            };
            readonly update: {
                readonly permission: true;
                readonly event: "account_updated";
            };
            readonly delete: {
                readonly permission: true;
                readonly event: "account_deleted";
            };
            readonly change_mapping: {
                readonly event: "mapping_changed";
            };
            readonly create_journal: {
                readonly event: "journal_created";
            };
            readonly update_journal: {
                readonly event: "journal_updated";
            };
            readonly delete_journal: {
                readonly event: "journal_deleted";
            };
            readonly post_journal: {
                readonly event: "journal_posted";
            };
            readonly reverse_journal: {
                readonly event: "journal_reversed";
            };
            readonly create_period: {
                readonly event: "period_created";
            };
            readonly close_period: {
                readonly event: "period_closed";
            };
        };
    };
};
//# sourceMappingURL=registry.d.ts.map