type VersionStatus = "draft" | "published" | "retired"

export type RevertCandidate = {
  status: VersionStatus
  versionNumber: number | null
}

export type RevertState =
  | { allowed: true; reasonKey: null }
  | { allowed: false; reasonKey: RevertBlockedReason }

/**
 * Why a revert is offered or refused, mirroring the server's own rules
 * (`REVERT_SOURCE_NOT_PUBLISHED`, `DRAFT_EXISTS`) so the button never invites a
 * request the API will reject. Permission is checked first: without it nothing
 * on this row is an action for this admin.
 */
export type RevertBlockedReason =
  | "businessApplications.versions.revertNeedsPermission"
  | "businessApplications.versions.revertBlockedByDraft"
  | "businessApplications.versions.revertNeedsPublished"

export const revertState = (
  version: RevertCandidate,
  { draftOpen, canRevert }: { draftOpen: boolean; canRevert: boolean }
): RevertState => {
  if (!canRevert) {
    return {
      allowed: false,
      reasonKey: "businessApplications.versions.revertNeedsPermission",
    }
  }
  if (version.status === "draft") {
    return {
      allowed: false,
      reasonKey: "businessApplications.versions.revertNeedsPublished",
    }
  }
  // The editor edits the single draft and clones from the newest published
  // version, so a second draft cannot exist beside it.
  if (draftOpen) {
    return {
      allowed: false,
      reasonKey: "businessApplications.versions.revertBlockedByDraft",
    }
  }
  return { allowed: true, reasonKey: null }
}

/** Published or retired versions a revert can start from, newest first (#1976). */
export const revertCandidates = <T extends RevertCandidate>(
  versions: T[]
): T[] =>
  versions
    .filter((v) => v.status !== "draft")
    .sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))
