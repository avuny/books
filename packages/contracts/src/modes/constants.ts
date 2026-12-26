/**
 * App Modes (docs/modules/app-modes/SPEC.md section 6). Stable IDs: never rename or reuse one.
 * A retired mode keeps its ID in MODE_RETIRED_IDS so stored references stay recognisable.
 */
export const MODE_IDS = [
  "inventory",
  "sales",
  "pos",
  "purchasing",
  "accounting",
  "crm",
  "people",
] as const
export type ModeId = (typeof MODE_IDS)[number]

/** IDs that once existed and must never be reused. Empty at launch. */
export const MODE_RETIRED_IDS: readonly string[] = []

/**
 * The shape of a mode id (#1192). The registry below is the code-owned catalog, but a mode id that
 * arrives from organization data is a plain string: the set of valid ids for an organization comes
 * from its assigned Business Applications, not from a list compiled here. Anything that validates a
 * mode id from untrusted input checks this pattern, and callers that hold the organization's catalog
 * check membership of it as well.
 */
export const MODE_ID_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/

/**
 * Every mode id this build knows: the registry's ids plus the retired ones, which stay recognised so
 * a stored grant is not dropped before it is migrated (SPEC 4.2 rule 4).
 *
 * This is the code-owned catalog, and it is the right answer only where the code's own catalog is the
 * only catalog available: the system-role seed, whose definitions are code. It is never a fallback
 * for an organization's catalog that could not be read — that path fails closed (#625 slice 4).
 * Everything that serves a user reads the organization's catalog instead (#1192).
 */
export const REGISTERED_MODE_IDS: readonly string[] = [
  ...MODE_IDS,
  ...MODE_RETIRED_IDS,
]

/** planned: roadmap only, never selectable. beta and ga: selectable once a destination is released. */
export const MODE_STATUSES = ["planned", "beta", "ga", "retired"] as const
export type ModeStatus = (typeof MODE_STATUSES)[number]

export const MODE_LAYOUTS = ["standard", "pos"] as const
export type ModeLayout = (typeof MODE_LAYOUTS)[number]

export const MODE_PLATFORMS = ["web", "mobile"] as const
export type ModePlatform = (typeof MODE_PLATFORMS)[number]

/** Offline capability shown to the user. Presentation only, never authorization. */
export const MODE_OFFLINE_KINDS = [
  "online_only",
  "offline_read",
  "offline_write_queue",
] as const
export type ModeOfflineKind = (typeof MODE_OFFLINE_KINDS)[number]

/** Global destinations sit outside operational modes (SPEC 6.4). */
export const GLOBAL_DESTINATION_IDS = [
  "global.overview",
  "global.settings",
  "global.plan",
  "global.suite-controls",
  "global.members",
  "global.roles",
  "global.invitations",
  "global.tax",
] as const
export type GlobalDestinationId = (typeof GLOBAL_DESTINATION_IDS)[number]

/** Phones show at most five primary destinations; the rest go under More. */
export const MODE_MOBILE_PRIMARY_MAX = 5

/** Icon names both clients map (lucide names, same set the sidebar uses). */
export const MODE_ICON_PATTERN = /^[a-z][a-z0-9-]*$/
