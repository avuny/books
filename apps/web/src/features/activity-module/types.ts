import type {
  ActivityDto,
  ActivityListItemDto,
  ActivityOffsetListResponse,
  ActivityOptionDto,
  ActivityStatus,
  ActivityType,
  CancelActivityInput,
  CompleteActivityInput,
  CreateActivityInput,
  DeleteActivityResponse,
  UpdateActivityInput,
} from "@avuny/contracts/activity"
import { ACTIVITY_STATUSES, ACTIVITY_TYPES } from "@avuny/contracts/activity"

export type {
  ActivityDto,
  ActivityListItemDto,
  ActivityOffsetListResponse,
  ActivityOptionDto,
  ActivityStatus,
  ActivityType,
  CancelActivityInput,
  CompleteActivityInput,
  CreateActivityInput,
  DeleteActivityResponse,
  UpdateActivityInput,
}
export { ACTIVITY_STATUSES, ACTIVITY_TYPES }

// UI-only types live here, never in the contracts.

/** What the signed-in user may do with activities; used ONLY to show/hide UI. */
export interface ActivityAbilities {
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canDelete: boolean
  canComplete: boolean
}

/** Follow-up queue group: an OPEN TASK bucketed by its due date. */
export type FollowUpGroup = "overdue" | "dueToday" | "dueThisWeek" | "later"

/** Which parent a new activity is attached to (create form). */
export type ActivityParentKind = "lead" | "opportunity"
