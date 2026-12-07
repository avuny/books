import type { ProductModuleKey } from "./product-modules.js"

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

export const LOCALES = ["en", "ar"] as const
export type Locale = (typeof LOCALES)[number]
export type Localized = Record<Locale, string>

/** Sidebar headings. Their order is the order of the sidebar. */
export const SIDEBAR_GROUPS = {
  users: { icon: "users", label: { en: "Users", ar: "المستخدمون" } },
  sales: { icon: "badge-percent", label: { en: "Sales", ar: "المبيعات" } },
  crm: { icon: "handshake", label: { en: "CRM", ar: "إدارة العملاء" } },
  hr: { icon: "users-round", label: { en: "HR", ar: "الموارد البشرية" } },
  purchases: { icon: "shopping-cart", label: { en: "Purchases", ar: "المشتريات" } },
  inventory: { icon: "boxes", label: { en: "Inventory", ar: "المخزون" } },
  accounting: { icon: "calculator", label: { en: "Accounting", ar: "المحاسبة" } },
} as const satisfies Record<string, { icon: string; label: Localized }>

export type SidebarGroup = keyof typeof SIDEBAR_GROUPS

export interface ActionSpec {
  /** A role can be granted this action on the module. */
  permission?: true
  /** Activity-log event name; logged as `<module>.<event>`. Omit if never logged. */
  event?: string
}

export interface SidebarSpec {
  group: SidebarGroup
  label: Localized
  /** Icon key understood by the web app (lucide names). */
  icon: string
  /** Org-relative path; the web app prefixes it with the active organization. */
  path: string
  /**
   * Hide this option when its product module is not "enabled" for the
   * organization (lead SPEC §B: "Lead entries MUST NOT render when the
   * module is disabled"). Every non-core sidebar option sets this: the
   * server enforces the module gate on those routes (module-gate.ts, party
   * suite check), so an unflagged entry would offer a screen whose writes
   * are refused (#986). Core options omit it — core is always on.
   */
  requiresModuleEnabled?: boolean
}

export interface ModuleSpec {
  /** The product module this registry module belongs to (SPEC 2.4, S1-01). */
  product: ProductModuleKey
  actions: Readonly<Record<string, ActionSpec>>
  /** Having one puts the module in the sidebar (order: group order, then order in MODULES). */
  sidebar?: SidebarSpec
  /** Permission statements may be narrowed to one record through `resource_id`. */
  scopable?: boolean
}

const READ = { read: { permission: true } } as const

const CRUD = {
  create: { permission: true, event: "created" },
  read: { permission: true },
  update: { permission: true, event: "updated" },
  delete: { permission: true, event: "deleted" },
} as const

/** Bulk data exchange (import and export). Logged once per job, never per row. */
const IMPORT_EXPORT = {
  import: { permission: true, event: "imported" },
  export: { permission: true, event: "exported" },
} as const

export const MODULES = {
  organization: {
    product: "core",
    actions: {
      // Logged, not grantable: there is no organization yet to scope a role to.
      create: { event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      transfer_ownership: { event: "ownership_transferred" },
    },
  },

  // Entitlement changes of an organization (saas-architecture R22). Logged by the entitlement
  // service in the transaction that changes the inputs; resource_id is the organization id.
  entitlement: {
    product: "core",
    actions: {
      recomputed: { event: "recomputed" },
      module_enabled: { event: "module_enabled" },
      module_disabled: { event: "module_disabled" },
    },
  },

  // -- users ---------------------------------------------------------------
  role: {
    product: "core",
    sidebar: {
      group: "users",
      icon: "shield-check",
      path: "/roles",
      label: { en: "Roles", ar: "الأدوار" },
    },
    actions: {
      ...CRUD,
      // Granting is checked as `assign:role`; the change is logged on the member
      // (`organization_user.roles_changed`).
      assign: { permission: true },
    },
  },
  organization_user: {
    product: "core",
    sidebar: {
      group: "users",
      icon: "users-round",
      path: "/users",
      label: { en: "Members", ar: "أعضاء المنظمة" },
    },
    actions: {
      read: { permission: true },
      update: { permission: true },
      deactivate: { permission: true, event: "deactivated" },
      reactivate: { event: "reactivated" },
      join: { event: "joined" },
      change_username: { event: "username_changed" },
      change_roles: { event: "roles_changed" },
      pos_pin_eligibility_changed: { event: "pos_pin_eligibility_changed" },
      pos_pin_enrolled: { event: "pos_pin_enrolled" },
      pos_pin_changed: { event: "pos_pin_changed" },
      pos_pin_reset: { event: "pos_pin_reset" },
      pos_pin_revoked: { event: "pos_pin_revoked" },
      pos_pin_verification_failed: { event: "pos_pin_verification_failed" },
      pos_pin_locked: { event: "pos_pin_locked" },
    },
  },
  organization_invitation: {
    product: "core",
    sidebar: {
      group: "users",
      icon: "mail",
      path: "/invitations",
      label: { en: "Organization invitations", ar: "دعوات المنظمة" },
    },
    actions: {
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true },
      resend: { event: "resent" },
      revoke: { event: "revoked" },
      accept: { event: "accepted" },
      decline: { event: "declined" },
    },
  },
  activity_log: { product: "core", actions: READ },

  // -- sales ---------------------------------------------------------------
  customer: {
    product: "sales",
    sidebar: {
      group: "sales",
      icon: "contact",
      path: "/customers",
      label: { en: "Customers", ar: "العملاء" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      delete: { permission: true, event: "deactivated" },
      reactivate: { event: "reactivated" },
      ...IMPORT_EXPORT,
    },
    scopable: false,
  },

  // -- crm -----------------------------------------------------------------
  // Lead (LP1, issue #236): the only CRM resource in v1. `list` is a
  // first: no other registry module defines a list action (read covers
  // list+get elsewhere), but SPEC §6.4 checks `list:lead` on the list and
  // options endpoints. `qualify` / `convert` are grantable lifecycle
  // permissions (sales_order confirm/close/cancel precedent); `disqualify`
  // and `reopen` are event-only — their endpoints check `update:lead`.
  lead: {
    product: "crm",
    sidebar: {
      group: "crm",
      icon: "user-plus",
      path: "/crm/leads",
      label: { en: "Leads", ar: "العملاء المحتملون" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      qualify: { permission: true, event: "qualified" },
      convert: { permission: true, event: "converted" },
      disqualify: { event: "disqualified" },
      reopen: { event: "reopened" },
    },
  },

  // -- crm: activity -------------------------------------------------------
  // Activity (ACT-P1, issue #238): the third CRM resource. `list` is a
  // distinct action (lead precedent). `complete` is a grantable lifecycle
  // permission (SPEC §8, ACT-D3); `cancel` is event-only — its endpoint
  // checks `complete:crm_activity` (SPEC §6.4). Sidebar entry is the
  // follow-ups view (/crm/follow-ups); the timeline lives on lead/deal
  // detail pages and needs no separate entry.
  crm_activity: {
    product: "crm",
    sidebar: {
      group: "crm",
      icon: "calendar-clock",
      path: "/crm/follow-ups",
      label: { en: "Follow-ups", ar: "المتابعات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      complete: { permission: true, event: "completed" },
      cancel: { event: "cancelled" },
    },
  },

  // -- crm: opportunity ----------------------------------------------------
  // Deal (DEAL-P1, issue #237): the second CRM resource. `list` is a
  // distinct action (lead precedent). `win` / `lose` are grantable
  // lifecycle permissions (SPEC §8); `advance` and `reopen` are
  // event-only — their endpoints check `update:opportunity`.
  opportunity: {
    product: "crm",
    sidebar: {
      group: "crm",
      icon: "target",
      path: "/crm/opportunities",
      label: { en: "Deals", ar: "الصفقات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      win: { permission: true, event: "won" },
      lose: { permission: true, event: "lost" },
      advance: { event: "advanced" },
      reopen: { event: "reopened" },
    },
  },

  // -- crm: campaign -------------------------------------------------------
  // Campaign (CAM-P1, issue #240): the fourth CRM resource. `list` is a
  // distinct action (lead precedent). Lifecycle `activate` / `complete` /
  // `cancel` are event-only — their endpoints check `update:campaign`
  // (SPEC §6.1, CAM-R5). Recipient add/remove are event-only too
  // (`recipient_added` / `recipient_removed`); their endpoints check
  // `update:campaign`. Sidebar entry is the campaign list (/crm/campaigns).
  campaign: {
    product: "crm",
    sidebar: {
      group: "crm",
      icon: "megaphone",
      path: "/crm/campaigns",
      label: { en: "Campaigns", ar: "الحملات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      activate: { event: "activated" },
      complete: { event: "completed" },
      cancel: { event: "cancelled" },
      recipient_added: { event: "recipient_added" },
      recipient_removed: { event: "recipient_removed" },
    },
  },

  // -- hr --------------------------------------------------------------------
  // HR scope (issue #464, D-SEC-6): grantable scope actions only, no
  // sidebar. Role-level HR scope (D-HR-22); keys are
  // `scope_own:hr-scope`, `scope_direct_reports:hr-scope` and
  // `scope_all:hr-scope`. First in the HR block so the role editor
  // shows it at the top of the HR resources.
  hr_scope: {
    product: "hr_core",
    actions: {
      scope_own: { permission: true },
      scope_direct_reports: { permission: true },
      scope_all: { permission: true },
    },
  },

  // Employee self-service (HR-12, issue #471): the /me home. My HR is
  // item #1 in the hr section (NAV.md §2 row 1), so this is the first
  // sidebar entry, before employee (hr_scope above has no sidebar).
  // `read` has no event (read-only actions are never logged,
  // REGISTRY.md §4). `request_change` logs
  // `hr_self.change_requested` and `decide` logs
  // `hr_self.change_decided` (H13, D-SS-1). The decider is never the
  // requester (H12, HR_SELF_SELF_DECISION, 403); `decide` is
  // grantable to HR Admin / HR Officer (D-HR-22). Icon `user` is in
  // the web sidebar ICON_MAP
  // (apps/web/src/features/organization/dashboard/org-dashboard-sidebar.tsx);
  // `circle-user-round` / `user-round` are not mapped there, so they
  // would render as the generic circle fallback — see NOTES.md.
  hr_self: {
    product: "hr_self_service",
    sidebar: {
      group: "hr",
      icon: "user",
      path: "/hr/me",
      label: { en: "My HR", ar: "موارد بشرية الخاصة بي" },
      requiresModuleEnabled: true,
    },
    actions: {
      read: { permission: true },
      request_change: { permission: true, event: "change_requested" },
      decide: { permission: true, event: "change_decided" },
    },
  },

  // Employee (HR-01, issue #463): the first HR resource. `list` is a
  // distinct action (lead precedent). `terminate` is a grantable lifecycle
  // permission (D-EMP-4) with event `terminated`; TERMINATED is terminal.
  // `read_sensitive` logs `employee.sensitive_read` once per unmasked
  // disclosure (D-SEC-1/2, #464). Activation / suspension go through
  // `update` with a status limited to ACTIVE / SUSPENDED (D-EMP-6).
  employee: {
    product: "hr_core",
    sidebar: {
      group: "hr",
      icon: "user",
      path: "/hr/employees",
      label: { en: "Employees", ar: "الموظفون" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      read_sensitive: { permission: true, event: "sensitive_read" },
      terminate: { permission: true, event: "terminated" },
    },
  },

  // -- hr: org structure -----------------------------------------------------
  // Organization structure (HR-02, issue #465): departments, positions,
  // branches and grades. `list` is a distinct action (lead precedent).
  // Departments and positions have sidebar entries (NAV.md rows 3-4);
  // branches and grades are tabs inside those screens, so they have no
  // sidebar entry. Statuses are ACTIVE / INACTIVE only (no DRAFT).
  // Grade salary bands are sensitive (H7 / D-ORG-10): `read_sensitive`
  // logs `hr_grade.sensitive_read` once per unmasked disclosure
  // (D-SEC-1/2, #464).
  hr_department: {
    product: "hr_core",
    sidebar: {
      group: "hr",
      icon: "network",
      path: "/hr/departments",
      label: { en: "Departments", ar: "الأقسام" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_position: {
    product: "hr_core",
    sidebar: {
      group: "hr",
      icon: "briefcase",
      path: "/hr/positions",
      label: { en: "Positions", ar: "الوظائف" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_branch: {
    product: "hr_core",
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_grade: {
    product: "hr_core",
    actions: {
      list: { permission: true },
      ...CRUD,
      read_sensitive: { permission: true, event: "sensitive_read" },
    },
  },

  // -- hr: attendance ------------------------------------------------------
  // Attendance (HR-03, issue #466): shifts, attendance records with
  // approval-only corrections, holiday calendars / holidays and overtime
  // rules. `list` is a distinct action (lead precedent). Records are
  // never deleted (H8 / R3): a closed record changes only through an
  // approved correction, so hr_attendance has no `delete` action and
  // `approve_correction` logs the `corrected` event (REGISTRY.md §4).
  // Holiday calendars and overtime rules are tabs inside the Holidays /
  // Shifts screens and corrections are a tab under Attendance, so none
  // of the three has a sidebar entry — but each has a MODULES entry of
  // its own (hr_branch / hr_grade precedent, server phase of #466), so
  // their activity-log events can be typed and their permissions
  // granted per resource. Correction approval itself still logs
  // `hr_attendance.corrected` on the record (see hr_attendance above).
  // Sidebar icons are the builder's pick (REGISTRY.md / NAV.md name no
  // icon for these three items, only the `users-round` group icon).
  hr_attendance: {
    product: "hr_attendance",
    sidebar: {
      group: "hr",
      icon: "clock",
      path: "/hr/attendance",
      label: { en: "Attendance", ar: "الحضور" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      approve_correction: { permission: true, event: "corrected" },
      read_all: { permission: true },
    },
  },
  hr_shift: {
    product: "hr_attendance",
    sidebar: {
      group: "hr",
      icon: "calendar-clock",
      path: "/hr/shifts",
      label: { en: "Shifts", ar: "الورديات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_holiday: {
    product: "hr_attendance",
    sidebar: {
      group: "hr",
      icon: "calendar-days",
      path: "/hr/holidays",
      label: { en: "Holidays", ar: "العطلات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },

  hr_holiday_calendar: {
    product: "hr_attendance",
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_overtime_rule: {
    product: "hr_attendance",
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_attendance_correction: {
    product: "hr_attendance",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      // No standalone update route: the decide endpoint is the update
      // for this resource (PENDING -> APPROVED / REJECTED), and the
      // service logs `hr_attendance_correction.updated` on rejection.
      // The action must exist so the event is a valid ActivityLogAction.
      update: { permission: true, event: "updated" },
    },
  },

  // -- hr: leave -----------------------------------------------------------
  // Leave (HR-04, issue #467): leave requests, leave types, policies and
  // the append-only ledger. `list` is a distinct action (lead precedent).
  // Requests are never deleted (leave SPEC §5 / REGISTRY.md §4 and
  // NAV.md §2 omit delete:hr_leave_request even though leave SPEC §5
  // lists it — open question D-LVE-1): a decided request stays as
  // history, and a DRAFT / PENDING request is cancelled instead.
  // Policies and the ledger are tabs inside the Leave types / Leave
  // requests screens, so neither has a sidebar entry — but each has a
  // MODULES entry of its own (hr_branch / hr_grade precedent), so their
  // activity-log events can be typed and their permissions granted per
  // resource. Sidebar icons are the builder's pick (REGISTRY.md / NAV.md
  // name no icon for these two items, only the `users-round` group icon);
  // `calendar-x` is a standard lucide name, not yet used in the repo —
  // the web phase confirms the icon resolves.
  hr_leave_request: {
    product: "hr_leave",
    sidebar: {
      group: "hr",
      icon: "calendar-x",
      path: "/hr/leave",
      label: { en: "Leave requests", ar: "طلبات الإجازة" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      approve: { permission: true, event: "approved" },
      read_all: { permission: true },
    },
  },
  hr_leave_type: {
    product: "hr_leave",
    sidebar: {
      group: "hr",
      icon: "tags",
      path: "/hr/leave-types",
      label: { en: "Leave types", ar: "أنواع الإجازات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },

  hr_leave_policy: {
    product: "hr_leave",
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_leave_ledger: {
    product: "hr_leave",
    actions: {
      list: { permission: true },
      adjust: { permission: true, event: "adjusted" },
    },
  },

  // -- hr: expenses --------------------------------------------------------
  // Expenses (HR-07, issue #470): claims, advances, loans and categories.
  // Claims and loans get sidebar entries (NAV.md #14–15); advances are
  // a tab under /hr/loans and categories a tab inside the expenses
  // screens, so neither has a sidebar entry — but each has a MODULES
  // entry of its own (hr_leave_policy / hr_leave_ledger precedent), so
  // their activity-log events can be typed and their permissions
  // granted per resource. Sidebar icons are the builder's pick
  // (REGISTRY.md / NAV.md name no icon for these items, only the
  // `users-round` group icon); `receipt` / `hand-coins` are standard
  // lucide names, not yet used in the repo — the web phase confirms
  // the icons resolve. Claims are never deleted (leave D-LVE-1
  // precedent, D-EXP-1): a DRAFT / SUBMITTED claim is cancelled
  // instead, and decided claims stay as history; the same holds for
  // advances and loans. Giving / settling / recovering an advance and
  // disbursing a loan log `hr_advance.updated` / `hr_loan.updated`
  // (D-EXP-2): the registry carries no dedicated action for those
  // transitions, so the update action's event is the valid one.
  // `read_all` mirrors hr_leave_request (scope bypass, module 13).
  hr_expense_claim: {
    product: "hr_expenses",
    sidebar: {
      group: "hr",
      icon: "receipt",
      path: "/hr/expenses",
      label: { en: "Expense claims", ar: "مطالبات المصروفات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      approve: { permission: true, event: "approved" },
      reimburse: { permission: true, event: "reimbursed" },
      read_all: { permission: true },
    },
  },
  hr_advance: {
    product: "hr_expenses",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      approve: { permission: true, event: "approved" },
      read_all: { permission: true },
    },
  },
  hr_loan: {
    product: "hr_expenses",
    sidebar: {
      group: "hr",
      icon: "hand-coins",
      path: "/hr/loans",
      label: { en: "Advances and loans", ar: "السلف والقروض" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      approve: { permission: true, event: "approved" },
      read_all: { permission: true },
    },
  },
  hr_expense_category: {
    product: "hr_expenses",
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },

  // -- hr: recruitment -------------------------------------------------------
  // Recruitment (HR-08, issue #472): job openings, applicants,
  // applications, interviews (with feedback) and offers. `list` is a
  // distinct action (lead precedent). Job openings and applicants get
  // sidebar entries (NAV.md rows 16-17); applications, interviews and
  // offers are tabs inside the applicant screen, so none of the three
  // has a sidebar entry — but each has a MODULES entry of its own
  // (hr_branch / hr_grade precedent), so their activity-log events can
  // be typed and their permissions granted per resource. Sidebar icons
  // are the builder's pick (REGISTRY.md / NAV.md name no icon for these
  // two items, only the `users-round` group icon); `briefcase-business`
  // and `user-search` are standard lucide names, not yet used in the
  // repo — the web phase confirms the icons resolve. Openings and
  // applicants are never deleted while they have dependent rows
  // (TEST-PLAN.md delete rule): an opening with applications and an
  // applicant with applications are refused (409), not cancelled.
  // Offers: proposed terms are sensitive (H7 / D-REC-4):
  // `read_sensitive` logs `hr_offer.sensitive_read` once per unmasked
  // disclosure (D-SEC-1/2, #464). Offer approval follows
  // H12 (D-REC-4): the actor who created the offer cannot approve it
  // (HR_OFFER_SELF_APPROVAL, 403). Applications move only through
  // `move` (D-REC-7): there is no generic status update, so the
  // `update` action exists for the move/hire endpoints' events and the
  // service logs `hr_application.updated` on a move. Feedback is
  // visible only to listed interviewers or HR grants (D-REC-5) and
  // never appears in list DTOs; it has no update or delete action
  // (one row per interviewer per interview, history). `read_all`
  // mirrors hr_leave_request (scope bypass, module 13). `export` on
  // hr_applicant is the explicit export action (D-REC-11).
  hr_job_opening: {
    product: "hr_recruitment",
    sidebar: {
      group: "hr",
      icon: "briefcase-business",
      path: "/hr/recruitment",
      label: { en: "Job openings", ar: "الوظائف الشاغرة" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      open: { event: "opened" },
      hold: { event: "held" },
      fill: { event: "filled" },
      close: { event: "closed" },
      read_all: { permission: true },
    },
  },
  hr_applicant: {
    product: "hr_recruitment",
    sidebar: {
      group: "hr",
      icon: "user-search",
      path: "/hr/applicants",
      label: { en: "Applicants", ar: "المتقدمون" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      withdraw_consent: { permission: true, event: "consent_withdrawn" },
      export: { permission: true, event: "exported" },
      read_all: { permission: true },
    },
  },
  hr_application: {
    product: "hr_recruitment",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      hire: { permission: true, event: "hired" },
      read_all: { permission: true },
    },
  },
  hr_interview: {
    product: "hr_recruitment",
    actions: {
      list: { permission: true },
      ...CRUD,
      read_all: { permission: true },
    },
  },
  hr_interview_feedback: {
    product: "hr_recruitment",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      read_all: { permission: true },
    },
  },
  hr_offer: {
    product: "hr_recruitment",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      approve: { permission: true, event: "approved" },
      record_outcome: { permission: true, event: "outcome_recorded" },
      read_sensitive: { permission: true, event: "sensitive_read" },
      read_all: { permission: true },
    },
  },

  // Onboarding and offboarding (HR 09, #473). The three registry
  // resources are the complete surface (D-ONB-8): template items,
  // instance items and asset handovers are nested rows managed through
  // their parents, with no registry resource of their own. The
  // template has no sidebar entry: it is edited as a tab on the
  // checklists page. `complete_item`, `skip_item`, `reopen_item`,
  // `cancel`, `complete`, `create_handover` and `complete_handover`
  // are logged but not grantable (lifecycle via endpoints,
  // never PATCH status). `review`, `approve` and `post` on the
  // settlement are grantable; `read_sensitive` masks amounts in the
  // list DTO (H7, D-ONB-1) and logs `hr_final_settlement.sensitive_read`
  // once per unmasked disclosure (D-SEC-1/2, #464). Posting refuses until the accounting owner
  // lands SALARIES_PAYABLE + the final_settlement event (D-ONB-2).
  hr_checklist_template: {
    product: "hr_onboarding",
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_checklist_instance: {
    product: "hr_onboarding",
    sidebar: {
      group: "hr",
      icon: "list-checks",
      path: "/hr/checklists",
      label: { en: "Checklists", ar: "قوائم المهام" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      complete_item: { event: "item_completed" },
      skip_item: { event: "item_skipped" },
      reopen_item: { event: "item_reopened" },
      cancel: { event: "cancelled" },
      complete: { event: "completed" },
      create_handover: { event: "handover_created" },
      complete_handover: { event: "handover_completed" },
    },
  },
  hr_final_settlement: {
    product: "hr_onboarding",
    sidebar: {
      group: "hr",
      icon: "receipt",
      path: "/hr/settlements",
      label: { en: "Final settlements", ar: "المستحقات النهائية" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      review: { permission: true, event: "reviewed" },
      approve: { permission: true, event: "approved" },
      post: { permission: true, event: "posted" },
      read_sensitive: { permission: true, event: "sensitive_read" },
      read_all: { permission: true },
    },
  },

  // Performance management (HR 10, #474). The three registry resources
  // are the complete surface (D-PERF-1): review templates and feedback
  // requests are nested rows managed through their parents, with no
  // registry resource of their own. The cycle has no sidebar entry: it
  // is edited as a tab on the reviews page. `close` is grantable on
  // both hr_review and hr_review_cycle (REGISTRY.md §4); hr_review
  // keeps `delete` (D-PERF-2: SPEC §5 wins), allowed only while the
  // review is not CLOSED and its cycle is not CLOSED. Goal weights
  // must total 10000 bps before a review can close (SPEC §4 R1,
  // D-PERF-13). Icons are the D-PERF-16 placeholders (star / target).
  hr_review: {
    product: "hr_performance",
    sidebar: {
      group: "hr",
      icon: "star",
      path: "/hr/reviews",
      label: { en: "Reviews", ar: "التقييمات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      read_all: { permission: true },
      close: { permission: true, event: "closed" },
    },
  },
  hr_goal: {
    product: "hr_performance",
    sidebar: {
      group: "hr",
      icon: "target",
      path: "/hr/goals",
      label: { en: "Goals", ar: "الأهداف" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_review_cycle: {
    product: "hr_performance",
    actions: {
      list: { permission: true },
      ...CRUD,
      close: { permission: true, event: "closed" },
    },
  },

  // Training and certifications (HR 11, #475). The four registry
  // resources are the complete surface (D-TRN-1): hr_course and
  // hr_certification carry the sidebar entries, hr_training_session
  // and hr_enrollment are tabs on the training screen. Permission
  // keys are hyphenated (list:hr-course etc., D-REC-3 precedent);
  // NAV.md / REGISTRY.md underscore rows are corrected in this PR.
  // `cancel` / `revoke` / `reminder_created` are logged but not
  // grantable (lifecycle via PATCH status / revoke fields, D-TRN-13);
  // reminders are nested rows with no registry resource (D-TRN-11).
  // Icons clipboard-list / shield-check already exist in the web
  // ICON_MAP, so no web icon addition is needed.
  hr_course: {
    product: "hr_training",
    sidebar: {
      group: "hr",
      icon: "clipboard-list",
      path: "/hr/training",
      label: { en: "Training", ar: "التدريب" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
    },
  },
  hr_training_session: {
    product: "hr_training",
    actions: {
      list: { permission: true },
      ...CRUD,
      cancel: { event: "cancelled" },
    },
  },
  hr_enrollment: {
    product: "hr_training",
    actions: {
      list: { permission: true },
      ...CRUD,
      cancel: { event: "cancelled" },
    },
  },
  hr_certification: {
    product: "hr_training",
    sidebar: {
      group: "hr",
      icon: "shield-check",
      path: "/hr/certifications",
      label: { en: "Certifications", ar: "الشهادات" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      ...CRUD,
      revoke: { event: "revoked" },
      reminder_created: { event: "reminder_created" },
    },
  },

  // HR reports (HR 14, #476, D-REP-3/4/15). One registry resource,
  // hr_report, is the complete surface: plain `read` opens the hub and
  // sidebar only and grants no report data (Viewer keeps plain read);
  // each report key has its own read_* action enforced per endpoint.
  // Payroll cost additionally requires read_sensitive (interim leg
  // until payroll #469 lands its own sensitive key, D-REP-4);
  // `read_sensitive` carries `hr_report.sensitive_read`, emitted only
  // once payroll figures exist (#469) (D-SEC-1/2, #464). `create`
  // is snapshot capture (event snapshot_captured, not "created") and
  // `export` is CSV export (event exported); both are grantable.
  // Permission keys are hyphenated (read:hr-report etc., D-REC-3
  // precedent); NAV.md / REGISTRY.md underscore rows are corrected in
  // this PR. Icon chart-column already exists in the web ICON_MAP.
  hr_report: {
    product: "hr_reports",
    sidebar: {
      group: "hr",
      icon: "chart-column",
      path: "/hr/reports",
      label: { en: "HR reports", ar: "تقارير الموارد البشرية" },
      requiresModuleEnabled: true,
    },
    actions: {
      read: { permission: true },
      read_headcount: { permission: true },
      read_turnover: { permission: true },
      read_absence: { permission: true },
      read_leave_liability: { permission: true },
      read_payroll_cost: { permission: true },
      read_certificates: { permission: true },
      create: { permission: true, event: "snapshot_captured" },
      export: { permission: true, event: "exported" },
      read_sensitive: { permission: true, event: "sensitive_read" },
    },
  },

  // -- purchases -----------------------------------------------------------
  vendor: {
    product: "purchasing",
    sidebar: {
      group: "purchases",
      icon: "truck",
      path: "/vendors",
      label: { en: "Vendors", ar: "الموردون" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      delete: { permission: true, event: "deactivated" },
      reactivate: { event: "reactivated" },
      ...IMPORT_EXPORT,
    },
    scopable: false,
  },
  purchase_order: {
    product: "purchasing",
    sidebar: {
      group: "purchases",
      icon: "clipboard-list",
      path: "/purchase-orders",
      label: { en: "Purchase orders", ar: "أوامر الشراء" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      confirm: { permission: true, event: "confirmed" },
      close: { permission: true, event: "closed" },
      cancel: { permission: true, event: "cancelled" },
      ...IMPORT_EXPORT,
    },
  },
  sales_order: {
    product: "sales",
    sidebar: {
      group: "sales",
      icon: "clipboard-check",
      path: "/sales-orders",
      label: { en: "Sales orders", ar: "أوامر البيع" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      confirm: { permission: true, event: "confirmed" },
      close: { permission: true, event: "closed" },
      cancel: { permission: true, event: "cancelled" },
      ...IMPORT_EXPORT,
    },
  },
  purchase_shipment: {
    product: "purchasing",
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  purchase_receipt: {
    product: "purchasing",
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  supplier_credit_note: {
    product: "purchasing",
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  purchase_return: {
    product: "purchasing",
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  sales_delivery: {
    product: "sales",
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  sales_invoice: {
    product: "sales",
    sidebar: {
      group: "sales",
      icon: "file-text",
      path: "/sales-invoices",
      label: { en: "Sales invoices", ar: "فواتير المبيعات" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  sales_credit_note: {
    product: "sales",
    sidebar: {
      group: "sales",
      icon: "file-text",
      path: "/sales-credit-notes",
      label: { en: "Credit notes", ar: "إشعارات الدائن" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  sales_return: {
    product: "sales",
    sidebar: {
      group: "sales",
      icon: "undo-2",
      path: "/sales-returns",
      label: { en: "Sales returns", ar: "مرتجعات المبيعات" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  customer_payment: {
    product: "sales",
    sidebar: {
      group: "sales",
      icon: "badge-dollar-sign",
      path: "/customer-payments",
      label: { en: "Customer payments", ar: "مدفوعات العملاء" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  vendor_bill: {
    product: "purchasing",
    sidebar: {
      group: "purchases",
      icon: "file-text",
      path: "/vendor-bills",
      label: { en: "Vendor bills", ar: "فواتير الموردين" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  vendor_payment: {
    product: "purchasing",
    sidebar: {
      group: "purchases",
      icon: "badge-dollar-sign",
      path: "/vendor-payments",
      label: { en: "Vendor payments", ar: "مدفوعات الموردين" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  payment_term: {
    product: "purchasing",
    actions: { ...CRUD, ...IMPORT_EXPORT },
  },
  // sales_order: {
  //   sidebar: {
  //     group: "sales",
  //     icon: "shopping-bag",
  //     path: "/sales-orders",
  //     label: { en: "Sales orders", ar: "أوامر البيع" },
  //   },
  //   actions: CRUD,
  // },
  // invoice: {
  //   sidebar: {
  //     group: "sales",
  //     icon: "file-text",
  //     path: "/invoices",
  //     label: { en: "Invoices", ar: "الفواتير" },
  //   },
  //   actions: CRUD,
  // },
  // receipt: {
  //   sidebar: {
  //     group: "sales",
  //     icon: "receipt",
  //     path: "/receipts",
  //     label: { en: "Receipts", ar: "الإيصالات" },
  //   },
  //   actions: CRUD,
  // },
  // report: {
  //   sidebar: {
  //     group: "sales",
  //     icon: "chart-column",
  //     path: "/reports",
  //     label: { en: "Reports", ar: "التقارير" },
  //   },
  //   actions: READ,
  // },

  // -- inventory (events: mirror your item/unit/item-category constants) ---
  item: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "package",
      path: "/items",
      label: { en: "Items", ar: "الأصناف" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      ...IMPORT_EXPORT,
      /**
       * Switching an item's unit mode or base unit. Not part of CRUD because it is not an edit:
       * it rewrites what every stored quantity means, so it is granted on its own and every
       * migration is logged (rule R-B of the item units series).
       */
      migrate_units: { permission: true, event: "unit_migrated" },
    },
  },
  item_category: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "tags",
      path: "/item-categories",
      label: { en: "Item categories", ar: "فئات الأصناف" },
      requiresModuleEnabled: true,
    },
    actions: { ...CRUD, ...IMPORT_EXPORT },
  },
  unit: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "ruler",
      path: "/units",
      label: { en: "Units", ar: "الوحدات" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      deactivate: { permission: true, event: "deactivated" },
      ...IMPORT_EXPORT,
    },
  },
  unit_collection: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "layers",
      path: "/unit-collections",
      label: { en: "Unit collections", ar: "مجموعات الوحدات" },
      requiresModuleEnabled: true,
    },
    actions: { ...CRUD, ...IMPORT_EXPORT },
  },
  unit_conversion: {
    product: "inventory",
    actions: { ...CRUD },
  },
  warehouse: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "warehouse",
      path: "/warehouses",
      label: { en: "Warehouses", ar: "المستودعات" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      deactivate: { permission: true, event: "deactivated" },
      reactivate: { event: "reactivated" },
      set_default: { event: "default_changed" },
      ...IMPORT_EXPORT,
    },
  },
  warehouse_location: {
    product: "inventory",
    actions: {
      ...CRUD,
      bulk_create: { event: "bulk_created" },
      move: { permission: true, event: "moved" },
      block: { permission: true, event: "blocked" },
      unblock: { event: "unblocked" },
      deactivate: { permission: true, event: "deactivated" },
      reactivate: { event: "reactivated" },
      change_barcode: { permission: true, event: "barcode_changed" },
      ...IMPORT_EXPORT,
    },
  },
  batch: {
    product: "inventory_advanced",
    actions: {
      ...CRUD,
      change_status: { permission: true, event: "status_changed" },
    },
  },
  stock_movement: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "arrow-left-right",
      path: "/stock-movements",
      label: { en: "Stock movements", ar: "حركات المخزون" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
    },
  },
  inventory_costing: {
    product: "inventory_costing",
    actions: {
      read: { permission: true },
      // FIFO to weighted average conversion of one item (inventory-costing SPEC R36).
      convert: { permission: true, event: "converted" },
    },
  },
  assembly_cost_type: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "hammer",
      path: "/assembly-cost-types",
      label: { en: "Assembly cost types", ar: "أنواع تكلفة التجميع" },
      requiresModuleEnabled: true,
    },
    actions: CRUD,
  },
  assembly_costing_settings: {
    product: "inventory",
    // Organization-level assembly costing policy (docs/modules/assembly-order/COSTING-SETTINGS.md,
    // #791). Read and update only: the row is created with the organization, so there is no create
    // or delete, and there is no sidebar entry until the settings screen ships.
    // The product is inventory, not assembly, on purpose: single-step assembly (bills of materials,
    // assembly orders, cost types) is built under the inventory product module, and the assembly
    // product module gates nothing yet (modules/product-modules.ts, the assembly entry). The policy
    // rides the same module as the screens that will set it.
    // Neither action needs a role seed entry. The permission catalog is derived from this registry
    // (role/permission-catalog.ts), the Administrator role holds allow("*", "*") and Viewer holds
    // allow("*", "read") (role/system-roles.ts), and a custom role is granted from the catalog. The
    // only system role without it is Team manager, which holds no inventory permission at all.
    actions: {
      read: { permission: true },
      update: { permission: true, event: "updated" },
    },
  },
  bill_of_materials: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "list-tree",
      path: "/boms",
      label: { en: "Bills of materials", ar: "قوائم المواد" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      // Lifecycle goes through update permission (SPEC section 8); events only.
      activate: { event: "activated" },
      deactivate: { event: "deactivated" },
      set_default: { event: "default_set" },
    },
  },
  assembly_order: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "clipboard-list",
      path: "/assembly-orders",
      label: { en: "Assembly orders", ar: "أوامر التجميع" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      post: { permission: true, event: "posted" },
      reverse: { permission: true, event: "reversed" },
      cancel: { permission: true, event: "cancelled" },
    },
  },
  inventory_adjustment: {
    product: "inventory",
    sidebar: {
      group: "inventory",
      icon: "sliders",
      path: "/inventory-adjustments",
      label: { en: "Inventory adjustments", ar: "تسويات المخزون" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      confirm: { permission: true, event: "confirmed" },
      cancel: { permission: true, event: "cancelled" },
      ...IMPORT_EXPORT,
    },
  },
  inventory_transfer: {
    product: "inventory_advanced",
    sidebar: {
      group: "inventory",
      icon: "truck",
      path: "/inventory-transfers",
      label: { en: "Inventory transfers", ar: "تحويلات المخزون" },
      requiresModuleEnabled: true,
    },
    actions: {
      ...CRUD,
      dispatch: { permission: true, event: "dispatched" },
      receive: { permission: true, event: "received" },
      return: { permission: true, event: "returned" },
      close_short: { permission: true, event: "closed_short" },
      cancel: { permission: true, event: "cancelled" },
      reverse: { permission: true, event: "reversed" },
    },
  },





  // -- accounting ----------------------------------------------------------
  // One resource covers the chart of accounts, journals and reports:
  //   read    accounts, mappings, journals, periods and every report
  //   create  accounts, manual journals (draft and post), opening balances, periods
  //   update  accounts, mappings, draft journals, reversals, closing a period
  //   delete  accounts that were never used, draft journals
  // The other actions are logged only; they are not separate permissions.
  accounting: {
    product: "accounting",
    sidebar: {
      group: "accounting",
      icon: "book-open",
      path: "/accounting",
      label: { en: "Accounting", ar: "المحاسبة" },
      requiresModuleEnabled: true,
    },
    actions: {
      create: { permission: true, event: "account_created" },
      read: { permission: true },
      // Money figures on their own (#1182): income, expenses, profit, cash, receivables,
      // payables, stock value. A distinct action on purpose, because RBAC matches the action
      // token exactly (`tokenMatches` in role/rbac.ts), so `allow("*", "read")` does not cover
      // it and a read-only role does not see the organization's money by default.
      read_financial: { permission: true },
      update: { permission: true, event: "account_updated" },
      delete: { permission: true, event: "account_deleted" },
      change_mapping: { event: "mapping_changed" },
      create_journal: { event: "journal_created" },
      update_journal: { event: "journal_updated" },
      delete_journal: { event: "journal_deleted" },
      post_journal: { event: "journal_posted" },
      reverse_journal: { event: "journal_reversed" },
      create_period: { event: "period_created" },
      close_period: { event: "period_closed" },
      ...IMPORT_EXPORT,
    },
  },
  // -- treasury: payment methods -------------------------------------------
  // F2 (#670, Treasury SPEC 2.6/5.2): the organisation-configurable payment
  // method catalogue. No sidebar entry in this slice: methods are managed
  // inside Treasury settings when the web surface arrives. The permissions
  // are registered now so the catalog can grant them; they control nothing
  // until the payment-method routes land in a later slice.
  payment_method: {
    product: "accounting",
    actions: {
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      // Logged only; enabling and disabling check `update:payment-method`
      // (tax precedent: activate/deactivate log events, check update).
      enable: { event: "enabled" },
      disable: { event: "disabled" },
    },
  },
  // -- tax -----------------------------------------------------------------
  // Tax (issue #479, docs/modules/tax/REGISTRY.md): standalone product
  // module `tax` (D-TAX-9). One sidebar entry under the accounting group
  // (D-TAX-7) on tax_code; the other resources are managed inside that
  // page. `list` is a distinct action (lead precedent). `signoff` is the
  // separate statutory sign-off permission (D-TAX-3, T13); activate and
  // deactivate log events but check `update:tax_code`. Bracket sets belong
  // to payroll and reports land in T7; both are registered here so their
  // permissions and events exist when the code arrives.
  tax_code: {
    product: "tax",
    sidebar: {
      group: "accounting",
      icon: "percent",
      path: "/tax",
      label: { en: "Tax", ar: "الضرائب" },
      requiresModuleEnabled: true,
    },
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
      signoff: { permission: true, event: "signed_off" },
      activate: { event: "activated" },
      deactivate: { event: "deactivated" },
    },
  },
  tax_rate: {
    product: "tax",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
    },
  },
  tax_group: {
    product: "tax",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
    },
  },
  tax_rule: {
    product: "tax",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
    },
  },
  tax_class: {
    product: "tax",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
    },
  },
  tax_party_profile: {
    product: "tax",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      delete: { permission: true, event: "deleted" },
    },
  },
  tax_bracket_set: {
    product: "tax",
    actions: {
      list: { permission: true },
      create: { permission: true, event: "created" },
      read: { permission: true },
      update: { permission: true, event: "updated" },
      signoff: { permission: true, event: "signed_off" },
    },
  },
  tax_policy: {
    product: "tax",
    actions: {
      read: { permission: true },
      update: { permission: true, event: "updated" },
    },
  },
  tax_report: {
    product: "tax",
    actions: {
      read: { permission: true },
    },
  },

  // -- offline sync --------------------------------------------------------
  // No sidebar entry: sync has no web page. The phone replays its
  // outbox through POST /sync/mutations and pulls deltas from
  // GET /sync/pull. Permissions gate the whole surface; the delegated
  // domain services enforce their own permissions per entity.
  // Events are the audit trail for every replayed mutation.
  // Phase 2: promotion / conflicts / presign reuse push:sync (and
  // pull:sync for bootstrap); no new permission keys — the
  // delegated services check their own permissions per step.
  // Phase 3: attachment confirm, capture recovery, reconciliation
  // and the hash-chained audit log reuse the same keys (read:sync
  // for health / reconciliation reads, push:sync for confirm and
  // recover); new audit events only, no new permission keys.
  sync: {
    product: "core",
    actions: {
      push: { permission: true, event: "mutation_applied" },
      pull: { permission: true, event: "pull" },
      read: { permission: true },
      mutation_duplicate: { event: "mutation_duplicate" },
      mutation_conflict: { event: "mutation_conflict" },
      mutation_failed: { event: "mutation_failed" },
      capture_expired: { event: "capture_expired" },
      capture_promoted: { event: "capture_promoted" },
      capture_promotion_failed: { event: "capture_promotion_failed" },
      conflict_resolved: { event: "conflict_resolved" },
      attachment_presigned: { event: "attachment_presigned" },
      attachment_confirmed: { event: "attachment_confirmed" },
      capture_recovered: { event: "capture_recovered" },
      reconciliation_run: { event: "reconciliation_run" },
    },
  },
} as const satisfies Record<string, ModuleSpec>

