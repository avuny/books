import type { CrmActivity } from "@avuny/db"
import type {
  ActivityDto,
  ActivityListItemDto,
  ActivityStatus,
  ActivityType,
} from "@avuny/contracts/activity"
import { deriveActivityStatus } from "./activity.rules.js"

export function toActivityDto(row: CrmActivity): ActivityDto {
  return {
    id: row.id,
    orgId: row.orgId,
    leadId: row.leadId,
    opportunityId: row.opportunityId,
    // DB stores type as text + CHECK built from the contracts constants
    // (SPEC §5.2), so the row type is string; the CHECK is the guarantee
    // that the value is a valid ActivityType.
    type: row.type as ActivityType,
    // Status is derived from completed_at / cancelled_at (ACT-D1); there
    // is no stored status column to drift out of sync.
    status: deriveActivityStatus(row) as ActivityStatus,
    title: row.title,
    body: row.body,
    dueAt: row.dueAt ? row.dueAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    outcome: row.outcome,
    assigneeId: row.assigneeId,
    followUpActivityId: row.followUpActivityId,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** List rows are lighter than the detail DTO (no body). */
export function toActivityListItemDto(row: CrmActivity): ActivityListItemDto {
  const { body: _omitted, ...dto } = toActivityDto(row)
  return dto
}
