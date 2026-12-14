import type { ActivityType } from "@avuny/contracts/activity"
import type { CrmActivity, NewCrmActivity, Tx } from "@avuny/db"
import type {
  ActivityListFilters,
  ActivityOptionRow,
  ActivityOptionsFilters,
  ActivityPatch,
  ActivityRepository,
  FollowUpQueueReportCounts,
  FollowUpQueueReportFilters,
} from "./activity.repository.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  ActivityParentRow,
  LeadPort,
  ModuleGate,
  OpportunityPort,
  PermissionChecker,
} from "./activity.types.js"

export const ACTIVITY_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeActivityRow(
  overrides: Partial<CrmActivity> = {}
): CrmActivity {
  return {
    id: "activity-1",
    orgId: "org-1",
    leadId: "lead-1",
    opportunityId: null,
    type: "TASK",
    title: "Call Sara",
    body: null,
    dueAt: new Date("2026-01-05T09:00:00Z"),
    completedAt: null,
    cancelledAt: null,
    outcome: null,
    assigneeId: "owner-1",
    followUpActivityId: null,
    createdBy: "owner-1",
    createdAt: ACTIVITY_TEST_NOW,
    updatedAt: ACTIVITY_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/**
 * In-memory ActivityRepository for unit tests: org-scoped, soft-delete
 * aware; list/options filtering and ordering mirror the Drizzle
 * repository.
 */
export function createFakeActivityRepository(
  initial: CrmActivity[] = []
): ActivityRepository & { rows: Map<string, CrmActivity> } {
  const rows = new Map<string, CrmActivity>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): CrmActivity[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const isOpen = (r: CrmActivity): boolean =>
    r.completedAt === null && r.cancelledAt === null

  const repo: ActivityRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewCrmActivity, "id" | "orgId">,
      _tx?: Tx
    ): Promise<CrmActivity> {
      const row: CrmActivity = {
        id: `activity-${seq++}`,
        orgId,
        leadId: values.leadId ?? null,
        opportunityId: values.opportunityId ?? null,
        type: values.type,
        title: values.title,
        body: values.body ?? null,
        dueAt: values.dueAt ?? null,
        completedAt: values.completedAt ?? null,
        cancelledAt: values.cancelledAt ?? null,
        outcome: values.outcome ?? null,
        assigneeId: values.assigneeId,
        followUpActivityId: values.followUpActivityId ?? null,
        createdBy: values.createdBy,
        createdAt: ACTIVITY_TEST_NOW,
        updatedAt: ACTIVITY_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<CrmActivity | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: ActivityListFilters,
      _tx?: Tx
    ): Promise<{ rows: CrmActivity[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const now = new Date()
      const filtered = alive(orgId)
        .filter((r) => !filters.leadId || r.leadId === filters.leadId)
        .filter(
          (r) =>
            !filters.opportunityId ||
            r.opportunityId === filters.opportunityId
        )
        .filter((r) => !filters.type || r.type === filters.type)
        .filter(
          (r) => !filters.assigneeId || r.assigneeId === filters.assigneeId
        )
        .filter(
          (r) =>
            filters.completed === undefined ||
            (filters.completed
              ? r.completedAt !== null
              : r.completedAt === null)
        )
        .filter(
          (r) =>
            !filters.overdue ||
            (r.type === "TASK" &&
              isOpen(r) &&
              r.dueAt !== null &&
              r.dueAt < now)
        )
        .filter((r) => !filters.dueFrom || (r.dueAt !== null && r.dueAt >= filters.dueFrom))
        .filter((r) => !filters.dueTo || (r.dueAt !== null && r.dueAt < filters.dueTo))
        .filter(
          (r) =>
            !q ||
            [r.title, r.body].some((v) => v?.toLowerCase().includes(q))
        )
      const byDue = filters.overdue || filters.dueFrom || filters.dueTo
      const sorted = filtered.sort((a, b) =>
        byDue
          ? (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0) ||
            a.id.localeCompare(b.id)
          : b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
      )
      const total = sorted.length
      const page = sorted.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listOptions(
      orgId: string,
      filters: ActivityOptionsFilters,
      _tx?: Tx
    ): Promise<ActivityOptionRow[]> {
      const q = filters.search?.toLowerCase()
      const sorted = alive(orgId)
        .filter(
          (r) =>
            !q ||
            [r.title, r.body].some((v) => v?.toLowerCase().includes(q))
        )
        .map((r) => ({
          id: r.id,
          name: r.title,
          sortKey: r.title.toLowerCase(),
        }))
        .sort(
          (a, b) => a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id)
        )
      const after = filters.after
      const windowed = after
        ? sorted.filter(
            (r) =>
              r.sortKey > after.name ||
              (r.sortKey === after.name && r.id > after.id)
          )
        : sorted
      return windowed.slice(0, filters.limit)
    },

    async followUpQueueReport(
      orgId: string,
      filters: FollowUpQueueReportFilters,
      _tx?: Tx
    ): Promise<FollowUpQueueReportCounts> {
      const scoped = alive(orgId).filter(
        (r) => !filters.assigneeId || r.assigneeId === filters.assigneeId
      )
      const tomorrow = new Date(
        filters.todayStart.getTime() + 24 * 60 * 60 * 1000
      )
      const open = { overdue: 0, dueToday: 0, dueThisWeek: 0, later: 0 }
      for (const r of scoped) {
        if (r.type !== "TASK" || !isOpen(r) || r.dueAt === null) continue
        if (r.dueAt < filters.todayStart) open.overdue++
        else if (r.dueAt < tomorrow) open.dueToday++
        else if (r.dueAt < filters.weekEnd) open.dueThisWeek++
        else open.later++
      }
      const inPeriod = scoped.filter(
        (r) =>
          (!filters.from || r.createdAt >= filters.from) &&
          (!filters.to || r.createdAt < filters.to)
      )
      const completed = inPeriod.filter(
        (r) => r.type === "TASK" && r.completedAt !== null
      ).length
      const byType = inPeriod.reduce(
        (acc, r) => {
          const row = acc.find((b) => b.type === r.type)
          if (row) row.count++
          // DB stores type as text + CHECK (SPEC §5.2), so the row type is
          // string; the CHECK is the guarantee (same cast as the mapper).
          else acc.push({ type: r.type as ActivityType, count: 1 })
          return acc
        },
        [] as { type: ActivityType; count: number }[]
      )
      return { open, completed, byType }
    },

    async update(
      orgId: string,
      id: string,
      patch: ActivityPatch,
      _tx?: Tx
    ): Promise<CrmActivity | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmActivity = {
        ...row,
        ...patch,
        updatedAt: ACTIVITY_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<CrmActivity | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: CrmActivity = {
        ...row,
        deletedAt: ACTIVITY_TEST_NOW,
        updatedAt: ACTIVITY_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },
  }

  return { ...repo, rows }
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

export class FakePermissionChecker implements PermissionChecker {
  private _allow: boolean
  checks: { key: string; orgId?: string; resourceId?: string }[] = []
  constructor(allow = true) {
    this._allow = allow
  }
  setAllow(allow: boolean) {
    this._allow = allow
  }
  async check(
    _subject: { userId: string },
    key: Parameters<PermissionChecker["check"]>[1],
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    return this._allow
  }
}

export class FakeModuleGate implements ModuleGate {
  private _states: Record<string, string>
  constructor(states: Record<string, string> = { crm: "enabled" }) {
    this._states = states
  }
  setState(module: string, state: string) {
    this._states[module] = state
  }
  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled">>> {
    return this._states as Partial<Record<string, "enabled">>
  }
}

/** Parent port backed by a fixed map of parent rows (org-scoped by key). */
export class FakeParentPort implements LeadPort, OpportunityPort {
  private _parents: Map<string, ActivityParentRow>
  constructor(parents: ActivityParentRow[] = []) {
    this._parents = new Map(parents.map((p) => [p.id, p]))
  }
  async findById(
    _orgId: string,
    id: string
  ): Promise<ActivityParentRow | null> {
    return this._parents.get(id) ?? null
  }
}
