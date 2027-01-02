import { resolveTranslation } from "@avuny/contracts/translations"

/**
 * Organisation app type + business application picker rules (#1772, slice 2b-3).
 *
 * An **app type** is the category (ERP, GYM, Dental); a **business application**
 * sits inside a type and is the assignable thing. The type constrains which
 * application an organisation may be given and grants nothing. Null type means
 * "not classified yet", never "no type".
 *
 * Pure logic, mirroring the server refusals in slices 2a/2b-1 so the screen can
 * say why before the admin clicks; the server stays the authority.
 */

/** PUT /platform-organizations/{orgId}/app-type (slice 2b-1). */
export const ORGANIZATION_APP_TYPE_PERMISSION =
  "update:platform-app-type" as const

/** PUT /platform-organizations/{orgId}/business-applications/{applicationId}. */
export const ORGANIZATION_APPLICATION_ASSIGN_PERMISSION =
  "update:platform-business-application" as const

export interface AppTypeOption {
  id: string
  key: string
  name: { en: string; ar: string }
  /** Stored translation map (#2073); absent on older payloads. */
  nameTranslations?: Record<string, string>
  isActive: boolean
}

export interface ApplicationOption {
  id: string
  key: string
  label: { en: string; ar: string }
  /** Stored translation map (#2073); absent on older payloads. */
  labelTranslations?: Record<string, string>
  /** Null = not classified yet (summary DTO field, slice 2b-1). */
  appTypeId: string | null
}

/**
 * Resolved display label for one locale (#2073): the shared resolver over the
 * stored map, with the legacy Arabic value folded in as the `ar` entry when
 * the map has none (rows written before the dual-write), and the English
 * base as the final fallback. Never a hand-rolled locale pick.
 */
export function resolvedCatalogLabel(
  localized: { en: string; ar: string },
  translations: Record<string, string> | undefined,
  locale: string
): string {
  const map = { ar: localized.ar, ...translations }
  return resolveTranslation(map, locale, localized.en)
}

export const resolvedAppTypeName = (
  option: AppTypeOption,
  locale: string
): string => resolvedCatalogLabel(option.name, option.nameTranslations, locale)

export const resolvedApplicationLabel = (
  option: ApplicationOption,
  locale: string
): string =>
  resolvedCatalogLabel(option.label, option.labelTranslations, locale)

export type ApplicationExclusion =
  /** Application belongs to a different app type than the organisation. */
  | "otherType"
  /** Organisation has a type; this application is not classified yet. */
  | "unclassifiedApplication"

export interface PartitionedApplications {
  offered: ApplicationOption[]
  excluded: { application: ApplicationOption; reason: ApplicationExclusion }[]
}

/**
 * The picker offers only applications of the organisation's app type, and the
 * excluded ones are returned with a reason so the screen states why they are
 * absent instead of hiding them silently (#1772 criterion 5).
 *
 * An unclassified organisation (null type) is offered everything: there is no
 * type to constrain by yet, and assigning classifies it (creation coupling).
 * An unclassified application is offered only to an unclassified organisation;
 * to a typed one it cannot be shown to belong, so it is excluded with reason.
 */
export function partitionApplications(
  organizationAppTypeId: string | null,
  applications: readonly ApplicationOption[]
): PartitionedApplications {
  const offered: ApplicationOption[] = []
  const excluded: PartitionedApplications["excluded"] = []
  for (const application of applications) {
    if (
      organizationAppTypeId === null ||
      application.appTypeId === organizationAppTypeId
    ) {
      offered.push(application)
    } else {
      excluded.push({
        application,
        reason:
          application.appTypeId === null
            ? "unclassifiedApplication"
            : "otherType",
      })
    }
  }
  return { offered, excluded }
}

export type AppTypeChangeState =
  { allowed: true; reasonKey: null } | { allowed: false; reasonKey: string }

/**
 * Setting the type on an organisation with no application assignment is
 * allowed; changing it while an assignment exists is refused until the owner
 * defines that case (server: ORGANIZATION_TYPE_CHANGE_UNDEFINED). Re-selecting
 * the current type is a no-op and always allowed.
 */
export function appTypeChangeState(input: {
  currentAppTypeId: string | null
  nextAppTypeId: string | null
  hasApplicationAssignment: boolean
  canUpdate: boolean
}): AppTypeChangeState {
  if (!input.canUpdate) {
    return {
      allowed: false,
      reasonKey: "organizations.appType.changeNeedsPermission",
    }
  }
  if (input.nextAppTypeId === input.currentAppTypeId) {
    return { allowed: true, reasonKey: null }
  }
  if (input.hasApplicationAssignment) {
    return {
      allowed: false,
      reasonKey: "organizations.appType.changeUndefined",
    }
  }
  return { allowed: true, reasonKey: null }
}

/** The assignment fields this screen reads (BaOrgAssignmentSummary). */
export interface AssignmentSummary {
  applicationId: string
  status: string
  isPrimary: boolean
}

/**
 * Removed assignments are history, not a current carrying: the server's
 * type-change guard counts active assignments only, so the screen does too.
 */
export function hasActiveAssignment(
  assignments: readonly AssignmentSummary[]
): boolean {
  return assignments.some((a) => a.status === "active")
}

/** The primary active assignment's application, else the first active one. */
export function primaryAssignedApplicationId(
  assignments: readonly AssignmentSummary[]
): string | null {
  const active = assignments.filter((a) => a.status === "active")
  return (active.find((a) => a.isPrimary) ?? active[0])?.applicationId ?? null
}

/** The full assignment fields the read-only list renders (#989 slice 1). */
export interface AssignmentListItem extends AssignmentSummary {
  id: string
  applicationKey: string
  pinnedVersionNumber: number | null
  /** Stored origin: admin, backfill or creation (contract enum). */
  source: string
  updatedAt: string
}

export interface PartitionedAssignments<T extends AssignmentListItem> {
  /** Active assignments: primary first, then application key. */
  current: T[]
  /** Removed assignments, kept as history: most recently updated first. */
  history: T[]
}

/**
 * Order assignments for display (#989 slice 1): what the organisation
 * currently carries first (primary ahead of the rest, then by application
 * key so the order is stable), removed assignments after as history, most
 * recently removed/updated first. Pure: the input array is not mutated.
 */
export function partitionAssignments<T extends AssignmentListItem>(
  assignments: readonly T[]
): PartitionedAssignments<T> {
  const byKey = (a: T, b: T) =>
    a.applicationKey.localeCompare(b.applicationKey) || a.id.localeCompare(b.id)
  const current = assignments
    .filter((a) => a.status === "active")
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || byKey(a, b))
  const history = assignments
    .filter((a) => a.status !== "active")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || byKey(a, b))
  return { current, history }
}

/** Locale key for an assignment status, or null for a value we do not know. */
export function assignmentStatusKey(status: string): string | null {
  switch (status) {
    case "active":
    case "removed":
      return `organizations.appType.assignments.status.${status}`
    default:
      return null
  }
}

/** Locale key for an assignment source, or null for a value we do not know. */
export function assignmentSourceKey(source: string): string | null {
  switch (source) {
    case "admin":
    case "backfill":
    case "creation":
      return `organizations.appType.assignments.source.${source}`
    default:
      return null
  }
}

/**
 * Assigning pins a published version; "assign this application" pins the
 * latest published one. Null when nothing is published yet (drafts and
 * retired versions are refused by the server).
 */
export function latestPublishedVersionId(
  versions: readonly {
    id: string
    status: string
    versionNumber: number | null
  }[]
): string | null {
  const published = versions.filter((v) => v.status === "published")
  if (published.length === 0) return null
  return [...published].sort(
    (a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0)
  )[0]!.id
}

export interface AssignmentActionState {
  /** Offer "make primary": active, not already primary, caller may update. */
  canSetPrimary: boolean
  /** Offer remove (behind a confirm): active and not a guarded primary. */
  canRemove: boolean
  /**
   * Why remove is refused, said before any click (#989 slice 2): the primary
   * cannot be removed while other active assignments exist (server
   * PRIMARY_REQUIRED); removing the only active assignment is allowed.
   */
  removeBlockedReasonKey: string | null
}

/**
 * Which assignment actions a row offers (#989 slice 2), mirroring the server
 * in organization-assignment.service.ts so the screen explains refusals
 * before the admin clicks; the server stays the authority. Removed rows are
 * history and offer nothing. Both actions need
 * `update:platform-business-application` (the assign permission).
 */
export function assignmentActionState(input: {
  assignment: AssignmentSummary
  assignments: readonly AssignmentSummary[]
  canUpdate: boolean
}): AssignmentActionState {
  const { assignment, assignments, canUpdate } = input
  if (!canUpdate || assignment.status !== "active") {
    return {
      canSetPrimary: false,
      canRemove: false,
      removeBlockedReasonKey: null,
    }
  }
  const otherActive = assignments.some(
    (a) =>
      a !== assignment &&
      a.status === "active" &&
      a.applicationId !== assignment.applicationId
  )
  const primaryGuarded = assignment.isPrimary && otherActive
  return {
    canSetPrimary: !assignment.isPrimary,
    canRemove: !primaryGuarded,
    removeBlockedReasonKey: primaryGuarded
      ? "organizations.appType.assignments.primaryRemoveBlocked"
      : null,
  }
}

/** Server error code -> locale key, so refusals surface as words, not codes. */
export function appTypeErrorKey(code: string | null | undefined): string {
  switch (code) {
    case "ORGANIZATION_TYPE_CHANGE_UNDEFINED":
      return "organizations.appType.changeUndefined"
    case "APPLICATION_TYPE_MISMATCH":
      return "organizations.appType.applicationMismatch"
    case "APP_TYPE_NOT_FOUND":
      return "organizations.appType.notFound"
    case "APP_TYPE_INACTIVE":
      return "organizations.appType.inactive"
    case "PRIMARY_REQUIRED":
      return "organizations.appType.assignments.primaryRequired"
    case "ORG_ASSIGNMENT_NOT_FOUND":
      return "organizations.appType.assignments.notFound"
    case "VERSION_NOT_PUBLISHED":
      return "organizations.appType.noPublishedVersion"
    default:
      return "organizations.appType.failed"
  }
}
