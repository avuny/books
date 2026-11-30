import {
  IMPORT_JOB_FINAL_STATUSES,
  IMPORT_JOB_TRANSITIONS,
  type ImportJobStatus,
} from "@avuny/contracts"

export const canTransition = (from: ImportJobStatus, to: ImportJobStatus): boolean =>
  IMPORT_JOB_TRANSITIONS[from].includes(to)

export const isFinalStatus = (status: ImportJobStatus): boolean =>
  (IMPORT_JOB_FINAL_STATUSES as readonly ImportJobStatus[]).includes(status)

/** All statuses that allow a move to `to`: the compare-and-set guard of a transition. */
export const statusesAllowingTransitionTo = (to: ImportJobStatus): ImportJobStatus[] =>
  (Object.keys(IMPORT_JOB_TRANSITIONS) as ImportJobStatus[]).filter((from) => canTransition(from, to))
