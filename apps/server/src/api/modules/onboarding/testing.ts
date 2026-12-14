import { randomUUID } from "node:crypto"
import type { Result } from "@avuny/utils"
import type {
  HrAssetHandover,
  HrChecklistInstance,
  HrChecklistInstanceItem,
  HrChecklistTemplate,
  HrChecklistTemplateItem,
  HrFinalSettlement,
  HrFinalSettlementLine,
  NewHrAssetHandover,
  NewHrChecklistInstance,
  NewHrChecklistInstanceItem,
  NewHrChecklistTemplate,
  NewHrChecklistTemplateItem,
  NewHrFinalSettlement,
  NewHrFinalSettlementLine,
  Tx,
} from "@avuny/db"
import type { EmployeeStatus } from "@avuny/contracts/employee"
import type { PermissionKey } from "@avuny/contracts"
import type {
  AssetHandoverListFilters,
  AssetHandoverPatch,
  ChecklistInstanceItemCounts,
  ChecklistInstanceItemListFilters,
  ChecklistInstanceItemPatch,
  ChecklistInstanceListFilters,
  ChecklistInstancePatch,
  ChecklistInstanceRow,
  MyChecklistTaskFilters,
  MyChecklistTaskRow,
} from "./checklist-instance.repository.js"
import type {
  ChecklistInstanceStatus,
  FinalSettlementStatus,
} from "@avuny/contracts/onboarding"
import type {
  ChecklistTemplateItemListFilters,
  ChecklistTemplateItemPatch,
  ChecklistTemplateListFilters,
  ChecklistTemplatePatch,
} from "./checklist-template.repository.js"
import type {
  FinalSettlementLineListFilters,
  FinalSettlementLinePatch,
  FinalSettlementListFilters,
  FinalSettlementPatch,
} from "./final-settlement.repository.js"
import type { ActivityLogOptions } from "../activity-log/index.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  AssetHandoverRepository,
  ChecklistInstanceItemRepository,
  ChecklistInstanceRepository,
  ChecklistTemplateItemRepository,
  ChecklistTemplateRepository,
  Clock,
  EmployeePort,
  FinalSettlementLineRepository,
  FinalSettlementRepository,
  ModuleGate,
  OnboardingScope,
  OnboardingScopeResolver,
  OnboardingServiceDeps,
  OrganizationPort,
  PermissionChecker,
  SettlementSourcePort,
} from "./onboarding.types.js"

export const ONBOARDING_TEST_NOW = new Date("2026-01-01T00:00:00Z")

/* ------------------------------------------------------------- row makers */

export function makeChecklistTemplateRow(
  overrides: Partial<HrChecklistTemplate> = {}
): HrChecklistTemplate {
  return {
    id: "template-1",
    orgId: "org-1",
    type: "ONBOARDING",
    nameEn: "New joiner checklist",
    nameAr: "قائمة مهام الموظف الجديد",
    descriptionEn: null,
    descriptionAr: null,
    isActive: true,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeChecklistTemplateItemRow(
  overrides: Partial<HrChecklistTemplateItem> = {}
): HrChecklistTemplateItem {
  return {
    id: "template-item-1",
    orgId: "org-1",
    templateId: "template-1",
    titleEn: "Sign the contract",
    titleAr: "توقيع العقد",
    ownerRole: "HR",
    dueOffsetDays: 0,
    sortOrder: 0,
    isRequired: true,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeChecklistInstanceRow(
  overrides: Partial<HrChecklistInstance> = {}
): HrChecklistInstance {
  return {
    id: "instance-1",
    orgId: "org-1",
    templateId: "template-1",
    employeeId: "employee-1",
    status: "NOT_STARTED",
    startDate: "2026-01-01",
    dueDate: "2026-01-08",
    notes: null,
    completedAt: null,
    completedBy: null,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeChecklistInstanceItemRow(
  overrides: Partial<HrChecklistInstanceItem> = {}
): HrChecklistInstanceItem {
  return {
    id: "instance-item-1",
    orgId: "org-1",
    instanceId: "instance-1",
    templateItemId: "template-item-1",
    titleEn: "Sign the contract",
    titleAr: "توقيع العقد",
    ownerRole: "HR",
    assigneeUserId: null,
    dueDate: "2026-01-01",
    sortOrder: 0,
    isRequired: true,
    status: "PENDING",
    note: null,
    completedBy: null,
    completedAt: null,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeAssetHandoverRow(
  overrides: Partial<HrAssetHandover> = {}
): HrAssetHandover {
  return {
    id: "handover-1",
    orgId: "org-1",
    instanceId: "instance-1",
    assetId: "asset-1",
    status: "PENDING",
    handedBy: null,
    handedAt: null,
    note: null,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeFinalSettlementRow(
  overrides: Partial<HrFinalSettlement> = {}
): HrFinalSettlement {
  return {
    id: "settlement-1",
    orgId: "org-1",
    employeeId: "employee-1",
    status: "DRAFT",
    approvalNote: null,
    reviewedBy: null,
    reviewedAt: null,
    approvedBy: null,
    approvedAt: null,
    postedAt: null,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeFinalSettlementLineRow(
  overrides: Partial<HrFinalSettlementLine> = {}
): HrFinalSettlementLine {
  return {
    id: "line-1",
    orgId: "org-1",
    settlementId: "settlement-1",
    kind: "SALARY_TO_DATE",
    sourceType: "MANUAL",
    sourceId: null,
    sourceData: null,
    label: "Salary to date",
    amountMinor: 50000,
    balanceHalfUnits: null,
    isPayable: true,
    note: null,
    sortOrder: 0,
    createdBy: "user-1",
    createdAt: ONBOARDING_TEST_NOW,
    updatedAt: ONBOARDING_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/* ------------------------------------------------------- fake repositories */

function scopeMatches(createdBy: string[], rowCreatedBy: string): boolean {
  return createdBy.includes(rowCreatedBy)
}

export function createFakeChecklistTemplateRepository(
  initial: HrChecklistTemplate[] = []
): ChecklistTemplateRepository & { rows: Map<string, HrChecklistTemplate> } {
  const rows = new Map<string, HrChecklistTemplate>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrChecklistTemplate[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: ChecklistTemplateRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrChecklistTemplate, "orgId">,
      _tx?: Tx
    ): Promise<HrChecklistTemplate> {
      const row: HrChecklistTemplate = {
        id: `template-${seq++}`,
        orgId,
        type: values.type ?? "ONBOARDING",
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        descriptionEn: values.descriptionEn ?? null,
        descriptionAr: values.descriptionAr ?? null,
        isActive: values.isActive ?? true,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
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
    ): Promise<HrChecklistTemplate | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: ChecklistTemplateListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrChecklistTemplate[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = alive(orgId)
        .filter((r) => !filters.type || r.type === filters.type)
        .filter((r) => filters.isActive === undefined || r.isActive === filters.isActive)
        .filter(
          (r) =>
            !q ||
            [r.nameEn, r.nameAr].some((v) => v?.toLowerCase().includes(q))
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: ChecklistTemplatePatch,
      _tx?: Tx
    ): Promise<HrChecklistTemplate | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrChecklistTemplate = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrChecklistTemplate | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrChecklistTemplate = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeChecklistTemplateItemRepository(
  initial: HrChecklistTemplateItem[] = []
): ChecklistTemplateItemRepository & {
  rows: Map<string, HrChecklistTemplateItem>
} {
  const rows = new Map<string, HrChecklistTemplateItem>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrChecklistTemplateItem[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const bySort = (a: HrChecklistTemplateItem, b: HrChecklistTemplateItem) =>
    a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)

  const repo: ChecklistTemplateItemRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrChecklistTemplateItem, "orgId">,
      _tx?: Tx
    ): Promise<HrChecklistTemplateItem> {
      const row: HrChecklistTemplateItem = {
        id: `template-item-${seq++}`,
        orgId,
        templateId: values.templateId,
        titleEn: values.titleEn,
        titleAr: values.titleAr,
        ownerRole: values.ownerRole,
        dueOffsetDays: values.dueOffsetDays ?? 0,
        sortOrder: values.sortOrder ?? 0,
        isRequired: values.isRequired ?? true,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      templateId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrChecklistTemplateItem | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.templateId !== templateId ||
        row.deletedAt !== null
      )
        return null
      return { ...row }
    },

    async list(
      orgId: string,
      templateId: string,
      filters: ChecklistTemplateItemListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrChecklistTemplateItem[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => r.templateId === templateId)
        .sort(bySort)
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listAllByTemplate(
      orgId: string,
      templateId: string,
      _tx?: Tx
    ): Promise<HrChecklistTemplateItem[]> {
      return alive(orgId)
        .filter((r) => r.templateId === templateId)
        .sort(bySort)
        .map((r) => ({ ...r }))
    },

    async update(
      orgId: string,
      templateId: string,
      id: string,
      patch: ChecklistTemplateItemPatch,
      _tx?: Tx
    ): Promise<HrChecklistTemplateItem | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.templateId !== templateId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrChecklistTemplateItem = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      templateId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrChecklistTemplateItem | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.templateId !== templateId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrChecklistTemplateItem = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDeleteByTemplate(
      orgId: string,
      templateId: string,
      _tx?: Tx
    ): Promise<number> {
      let count = 0
      for (const row of alive(orgId)) {
        if (row.templateId !== templateId) continue
        rows.set(row.id, {
          ...row,
          deletedAt: ONBOARDING_TEST_NOW,
          updatedAt: ONBOARDING_TEST_NOW,
        })
        count++
      }
      return count
    },

    async findMaxSortOrder(
      orgId: string,
      templateId: string,
      _tx?: Tx
    ): Promise<number | null> {
      const items = alive(orgId).filter((r) => r.templateId === templateId)
      if (items.length === 0) return null
      return Math.max(...items.map((r) => r.sortOrder))
    },

    async countByTemplate(
      orgId: string,
      templateId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.templateId === templateId).length
    },

    async countByTemplateMany(
      orgId: string,
      templateIds: string[],
      _tx?: Tx
    ): Promise<Map<string, number>> {
      const counts = new Map<string, number>()
      for (const row of alive(orgId)) {
        if (!templateIds.includes(row.templateId)) continue
        counts.set(row.templateId, (counts.get(row.templateId) ?? 0) + 1)
      }
      return counts
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeChecklistInstanceRepository(
  initial: HrChecklistInstance[] = [],
  templateRows: Map<string, HrChecklistTemplate> = new Map()
): ChecklistInstanceRepository & { rows: Map<string, HrChecklistInstance> } {
  const rows = new Map<string, HrChecklistInstance>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrChecklistInstance[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const withType = (row: HrChecklistInstance): ChecklistInstanceRow => ({
    instance: { ...row },
    templateType:
      (templateRows.get(row.templateId)?.type as ChecklistInstanceRow["templateType"]) ??
      null,
  })

  const repo: ChecklistInstanceRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrChecklistInstance, "orgId">,
      _tx?: Tx
    ): Promise<HrChecklistInstance> {
      const row: HrChecklistInstance = {
        id: `instance-${seq++}`,
        orgId,
        templateId: values.templateId,
        employeeId: values.employeeId,
        status: values.status ?? "NOT_STARTED",
        startDate: values.startDate,
        dueDate: values.dueDate ?? null,
        notes: values.notes ?? null,
        completedAt: values.completedAt ?? null,
        completedBy: values.completedBy ?? null,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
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
    ): Promise<HrChecklistInstance | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findByIdWithType(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<ChecklistInstanceRow | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return withType(row)
    },

    async list(
      orgId: string,
      filters: ChecklistInstanceListFilters,
      _tx?: Tx
    ): Promise<{ rows: ChecklistInstanceRow[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter((r) => !filters.templateId || r.templateId === filters.templateId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !filters.type ||
            templateRows.get(r.templateId)?.type === filters.type
        )
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map(withType), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: ChecklistInstancePatch,
      _tx?: Tx
    ): Promise<HrChecklistInstance | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrChecklistInstance = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrChecklistInstance | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrChecklistInstance = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async findOpenByTemplateAndEmployee(
      orgId: string,
      templateId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<HrChecklistInstance | null> {
      const row = alive(orgId).find(
        (r) =>
          r.templateId === templateId &&
          r.employeeId === employeeId &&
          (r.status === "NOT_STARTED" || r.status === "IN_PROGRESS")
      )
      return row ? { ...row } : null
    },

    async countInstances(
      orgId: string,
      templateId: string,
      _tx?: Tx
    ): Promise<number> {
      return alive(orgId).filter((r) => r.templateId === templateId).length
    },

    async countOpen(orgId: string, _tx?: Tx): Promise<number> {
      return alive(orgId).filter(
        (r) => r.status === "NOT_STARTED" || r.status === "IN_PROGRESS"
      ).length
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeChecklistInstanceItemRepository(
  initial: HrChecklistInstanceItem[] = [],
  instanceRows: Map<string, HrChecklistInstance> = new Map()
): ChecklistInstanceItemRepository & {
  rows: Map<string, HrChecklistInstanceItem>
} {
  const rows = new Map<string, HrChecklistInstanceItem>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrChecklistInstanceItem[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const bySort = (
    a: HrChecklistInstanceItem,
    b: HrChecklistInstanceItem
  ) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)

  const countsFor = (
    instanceId: string,
    items: HrChecklistInstanceItem[]
  ): ChecklistInstanceItemCounts => ({
    total: items.length,
    completed: items.filter((i) => i.status === "COMPLETED").length,
    skipped: items.filter((i) => i.status === "SKIPPED").length,
  })

  const repo: ChecklistInstanceItemRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrChecklistInstanceItem, "orgId">,
      _tx?: Tx
    ): Promise<HrChecklistInstanceItem> {
      const row: HrChecklistInstanceItem = {
        id: `instance-item-${seq++}`,
        orgId,
        instanceId: values.instanceId,
        templateItemId: values.templateItemId ?? null,
        titleEn: values.titleEn,
        titleAr: values.titleAr,
        ownerRole: values.ownerRole,
        assigneeUserId: values.assigneeUserId ?? null,
        dueDate: values.dueDate ?? null,
        sortOrder: values.sortOrder ?? 0,
        isRequired: values.isRequired ?? true,
        status: values.status ?? "PENDING",
        note: values.note ?? null,
        completedBy: values.completedBy ?? null,
        completedAt: values.completedAt ?? null,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      instanceId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrChecklistInstanceItem | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.instanceId !== instanceId ||
        row.deletedAt !== null
      )
        return null
      return { ...row }
    },

    async list(
      orgId: string,
      instanceId: string,
      filters: ChecklistInstanceItemListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrChecklistInstanceItem[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => r.instanceId === instanceId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !filters.assigneeUserId ||
            r.assigneeUserId === filters.assigneeUserId
        )
        .sort(bySort)
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      instanceId: string,
      id: string,
      patch: ChecklistInstanceItemPatch,
      _tx?: Tx
    ): Promise<HrChecklistInstanceItem | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.instanceId !== instanceId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrChecklistInstanceItem = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      instanceId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrChecklistInstanceItem | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.instanceId !== instanceId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrChecklistInstanceItem = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDeleteByInstance(
      orgId: string,
      instanceId: string,
      _tx?: Tx
    ): Promise<number> {
      let count = 0
      for (const row of alive(orgId)) {
        if (row.instanceId !== instanceId) continue
        rows.set(row.id, {
          ...row,
          deletedAt: ONBOARDING_TEST_NOW,
          updatedAt: ONBOARDING_TEST_NOW,
        })
        count++
      }
      return count
    },

    async countByInstance(
      orgId: string,
      instanceId: string,
      _tx?: Tx
    ): Promise<ChecklistInstanceItemCounts> {
      const items = alive(orgId).filter((r) => r.instanceId === instanceId)
      return countsFor(instanceId, items)
    },

    async countByInstanceMany(
      orgId: string,
      instanceIds: string[],
      _tx?: Tx
    ): Promise<Map<string, ChecklistInstanceItemCounts>> {
      const counts = new Map<string, ChecklistInstanceItemCounts>()
      for (const instanceId of instanceIds) {
        const items = alive(orgId).filter((r) => r.instanceId === instanceId)
        counts.set(instanceId, countsFor(instanceId, items))
      }
      return counts
    },

    async listMyTasks(
      orgId: string,
      filters: MyChecklistTaskFilters,
      _tx?: Tx
    ): Promise<{ rows: MyChecklistTaskRow[]; total: number }> {
      const filtered = alive(orgId)
        .filter((item) => {
          const instance = instanceRows.get(item.instanceId)
          if (
            !instance ||
            instance.orgId !== orgId ||
            instance.deletedAt !== null
          )
            return false
          const assigned = item.assigneeUserId === filters.assigneeUserId
          const ownEmployee =
            filters.employeeId !== null &&
            item.ownerRole === "EMPLOYEE" &&
            instance.employeeId === filters.employeeId
          return assigned || ownEmployee
        })
        .filter((r) => !filters.status || r.status === filters.status)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return {
        rows: page.map((item) => {
          const instance = instanceRows.get(item.instanceId)!
          return {
            item: { ...item },
            templateId: instance.templateId,
            employeeId: instance.employeeId,
            instanceStatus: instance.status as ChecklistInstanceStatus,
          }
        }),
        total,
      }
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeAssetHandoverRepository(
  initial: HrAssetHandover[] = []
): AssetHandoverRepository & { rows: Map<string, HrAssetHandover> } {
  const rows = new Map<string, HrAssetHandover>(
    initial.map((r) => [r.id, { ...r }])
  )

  const alive = (orgId: string): HrAssetHandover[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: AssetHandoverRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrAssetHandover, "orgId">,
      _tx?: Tx
    ): Promise<HrAssetHandover> {
      const row: HrAssetHandover = {
        id: randomUUID(),
        orgId,
        instanceId: values.instanceId,
        assetId: values.assetId,
        status: values.status ?? "PENDING",
        handedBy: values.handedBy ?? null,
        handedAt: values.handedAt ?? null,
        note: values.note ?? null,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      instanceId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrAssetHandover | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.instanceId !== instanceId ||
        row.deletedAt !== null
      )
        return null
      return { ...row }
    },

    async list(
      orgId: string,
      instanceId: string,
      filters: AssetHandoverListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrAssetHandover[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => r.instanceId === instanceId)
        .filter((r) => !filters.status || r.status === filters.status)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      instanceId: string,
      id: string,
      patch: AssetHandoverPatch,
      _tx?: Tx
    ): Promise<HrAssetHandover | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.instanceId !== instanceId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrAssetHandover = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      instanceId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrAssetHandover | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.instanceId !== instanceId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrAssetHandover = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDeleteByInstance(
      orgId: string,
      instanceId: string,
      _tx?: Tx
    ): Promise<number> {
      let count = 0
      for (const row of alive(orgId)) {
        if (row.instanceId !== instanceId) continue
        rows.set(row.id, {
          ...row,
          deletedAt: ONBOARDING_TEST_NOW,
          updatedAt: ONBOARDING_TEST_NOW,
        })
        count++
      }
      return count
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeFinalSettlementRepository(
  initial: HrFinalSettlement[] = []
): FinalSettlementRepository & { rows: Map<string, HrFinalSettlement> } {
  const rows = new Map<string, HrFinalSettlement>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrFinalSettlement[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const repo: FinalSettlementRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrFinalSettlement, "orgId">,
      _tx?: Tx
    ): Promise<HrFinalSettlement> {
      const row: HrFinalSettlement = {
        id: `settlement-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        status: values.status ?? "DRAFT",
        approvalNote: values.approvalNote ?? null,
        reviewedBy: values.reviewedBy ?? null,
        reviewedAt: values.reviewedAt ?? null,
        approvedBy: values.approvedBy ?? null,
        approvedAt: values.approvedAt ?? null,
        postedAt: values.postedAt ?? null,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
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
    ): Promise<HrFinalSettlement | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async list(
      orgId: string,
      filters: FinalSettlementListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrFinalSettlement[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) => !filters.createdBy || scopeMatches(filters.createdBy, r.createdBy)
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async update(
      orgId: string,
      id: string,
      patch: FinalSettlementPatch,
      _tx?: Tx
    ): Promise<HrFinalSettlement | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrFinalSettlement = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrFinalSettlement | null> {
      const row = rows.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrFinalSettlement = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async findActiveByEmployee(
      orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<HrFinalSettlement | null> {
      const row = alive(orgId).find(
        (r) =>
          r.employeeId === employeeId &&
          (r.status === "DRAFT" ||
            r.status === "REVIEWED" ||
            r.status === "APPROVED")
      )
      return row ? { ...row } : null
    },

    async countByStatuses(
      orgId: string,
      statuses: FinalSettlementStatus[],
      _tx?: Tx
    ): Promise<number> {
      if (statuses.length === 0) return 0
      return alive(orgId).filter((r) => statuses.includes(r.status as FinalSettlementStatus)).length
    },
  }
  return Object.assign(repo, { rows })
}

export function createFakeFinalSettlementLineRepository(
  initial: HrFinalSettlementLine[] = []
): FinalSettlementLineRepository & {
  rows: Map<string, HrFinalSettlementLine>
} {
  const rows = new Map<string, HrFinalSettlementLine>(
    initial.map((r) => [r.id, { ...r }])
  )
  let seq = initial.length + 1

  const alive = (orgId: string): HrFinalSettlementLine[] =>
    [...rows.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const bySort = (a: HrFinalSettlementLine, b: HrFinalSettlementLine) =>
    a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)

  const repo: FinalSettlementLineRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insert(
      orgId: string,
      values: Omit<NewHrFinalSettlementLine, "orgId">,
      _tx?: Tx
    ): Promise<HrFinalSettlementLine> {
      const row: HrFinalSettlementLine = {
        id: `line-${seq++}`,
        orgId,
        settlementId: values.settlementId,
        kind: values.kind,
        sourceType: values.sourceType ?? "MANUAL",
        sourceId: values.sourceId ?? null,
        sourceData: values.sourceData ?? null,
        label: values.label,
        amountMinor: values.amountMinor,
        balanceHalfUnits: values.balanceHalfUnits ?? null,
        isPayable: values.isPayable ?? true,
        note: values.note ?? null,
        sortOrder: values.sortOrder ?? 0,
        createdBy: values.createdBy,
        createdAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rows.set(row.id, row)
      return { ...row }
    },

    async findById(
      orgId: string,
      settlementId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrFinalSettlementLine | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.settlementId !== settlementId ||
        row.deletedAt !== null
      )
        return null
      return { ...row }
    },

    async list(
      orgId: string,
      settlementId: string,
      filters: FinalSettlementLineListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrFinalSettlementLine[]; total: number }> {
      const filtered = alive(orgId)
        .filter((r) => r.settlementId === settlementId)
        .filter((r) => !filters.kind || r.kind === filters.kind)
        .sort(bySort)
      const total = filtered.length
      const page = filtered.slice(
        (filters.page - 1) * filters.pageSize,
        filters.page * filters.pageSize
      )
      return { rows: page.map((r) => ({ ...r })), total }
    },

    async listBySettlement(
      orgId: string,
      settlementId: string,
      _tx?: Tx
    ): Promise<HrFinalSettlementLine[]> {
      return alive(orgId)
        .filter((r) => r.settlementId === settlementId)
        .sort(bySort)
        .map((r) => ({ ...r }))
    },

    async listBySettlementIds(
      orgId: string,
      settlementIds: string[],
      _tx?: Tx
    ): Promise<Map<string, HrFinalSettlementLine[]>> {
      const bySettlement = new Map<string, HrFinalSettlementLine[]>()
      for (const row of alive(orgId)) {
        if (!settlementIds.includes(row.settlementId)) continue
        const list = bySettlement.get(row.settlementId) ?? []
        list.push({ ...row })
        bySettlement.set(row.settlementId, list)
      }
      for (const list of bySettlement.values()) list.sort(bySort)
      return bySettlement
    },

    async update(
      orgId: string,
      settlementId: string,
      id: string,
      patch: FinalSettlementLinePatch,
      _tx?: Tx
    ): Promise<HrFinalSettlementLine | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.settlementId !== settlementId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrFinalSettlementLine = {
        ...row,
        ...patch,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDelete(
      orgId: string,
      settlementId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrFinalSettlementLine | null> {
      const row = rows.get(id)
      if (
        !row ||
        row.orgId !== orgId ||
        row.settlementId !== settlementId ||
        row.deletedAt !== null
      )
        return null
      const updated: HrFinalSettlementLine = {
        ...row,
        deletedAt: ONBOARDING_TEST_NOW,
        updatedAt: ONBOARDING_TEST_NOW,
      }
      rows.set(id, updated)
      return { ...updated }
    },

    async softDeleteBySettlement(
      orgId: string,
      settlementId: string,
      _tx?: Tx
    ): Promise<number> {
      let count = 0
      for (const row of alive(orgId)) {
        if (row.settlementId !== settlementId) continue
        rows.set(row.id, {
          ...row,
          deletedAt: ONBOARDING_TEST_NOW,
          updatedAt: ONBOARDING_TEST_NOW,
        })
        count++
      }
      return count
    },

    async findMaxSortOrder(
      orgId: string,
      settlementId: string,
      _tx?: Tx
    ): Promise<number | null> {
      const lines = alive(orgId).filter(
        (r) => r.settlementId === settlementId
      )
      if (lines.length === 0) return null
      return Math.max(...lines.map((r) => r.sortOrder))
    },
  }
  return Object.assign(repo, { rows })
}

/* ------------------------------------------------------------ fake ports */

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  /** Every successful call with its options, for `required`-mode assertions. */
  readonly calls: { entry: ActivityLogEntry; opts?: ActivityLogOptions }[] = []
  /**
   * Set to make the next `required` call throw once, recording
   * nothing (sensitive-read audit failure, D-SEC-3). Best-effort
   * state-change entries never throw, mirroring the production
   * port, whose best-effort mode swallows write failures.
   */
  failNext = false

  async log(entry: ActivityLogEntry, opts?: ActivityLogOptions): Promise<void> {
    if (this.failNext && opts?.required) {
      this.failNext = false
      throw new Error("FakeActivityLog: failNext")
    }
    this.entries.push({ ...entry })
    this.calls.push({ entry, opts })
  }
}

/**
 * Grants that a blanket `setAllow(true)` never covers. The `read_all`
 * grant and `read_sensitive` widen what an actor may see (H7
 * settlement amounts), so a spec actor holds them only when the test
 * allows them explicitly — otherwise every `setAllow(true)` actor
 * would silently hold them and the masking tests could never fail.
 * Every other key follows `allowAll`, then the allow-list.
 */
const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  "read_all:hr-final-settlement",
  "read_sensitive:hr-final-settlement",
])

export class FakePermissionChecker implements PermissionChecker {
  /** Keys the checker allows; everything else is denied. */
  allowed = new Set<string>()
  /** Every check, in order — the spec asserts the key and the org. */
  checks: { key: PermissionKey; orgId?: string; resourceId?: string }[] = []
  /** When set, overrides the allow-list for every non-sensitive key. */
  private allowAll: boolean | null = null

  allow(...keys: PermissionKey[]): this {
    for (const key of keys) this.allowed.add(key)
    return this
  }

  deny(...keys: PermissionKey[]): this {
    for (const key of keys) this.allowed.delete(key)
    return this
  }

  /** Allow (or deny) every non-sensitive key at once. */
  setAllow(allow: boolean): this {
    this.allowAll = allow
    return this
  }

  async check(
    _subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    if (SENSITIVE_KEYS.has(key)) return this.allowed.has(key)
    if (this.allowAll !== null) return this.allowAll
    return this.allowed.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private states: Partial<Record<string, "enabled" | "disabled" | "locked">> = {
    hr_onboarding: "enabled",
  }

  constructor(
    initial: Partial<Record<string, "enabled" | "disabled" | "locked">> = {}
  ) {
    this.states = { hr_onboarding: "enabled", ...initial }
  }

  setState(
    key: string,
    state: "enabled" | "disabled" | "locked"
  ): this {
    this.states[key] = state
    return this
  }

  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<string, "enabled" | "disabled">>> {
    return this.states as never
  }
}

export interface FakeEmployee {
  id: string
  orgId: string
  status: EmployeeStatus
  userId: string | null
  /** Display-name parts; both present => the port resolves a name. */
  firstNameEn?: string
  lastNameEn?: string
}

export class FakeEmployeePort implements EmployeePort {
  /** Employees the port knows, keyed by id. */
  employees = new Map<string, FakeEmployee>()

  addEmployee(employee: FakeEmployee): this {
    this.employees.set(employee.id, { ...employee })
    return this
  }

  async findEmployee(
    orgId: string,
    employeeId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null> {
    const row = this.employees.get(employeeId)
    if (!row || row.orgId !== orgId) return null
    return { id: row.id, status: row.status }
  }

  async findEmployeeByUserId(
    orgId: string,
    userId: string
  ): Promise<{ id: string; status: EmployeeStatus } | null> {
    const row = [...this.employees.values()].find(
      (e) => e.orgId === orgId && e.userId === userId
    )
    if (!row) return null
    return { id: row.id, status: row.status }
  }

  async findEmployeeNames(
    orgId: string,
    employeeIds: readonly string[]
  ): Promise<Map<string, string>> {
    const names = new Map<string, string>()
    for (const id of employeeIds) {
      const row = this.employees.get(id)
      if (!row || row.orgId !== orgId) continue
      if (row.firstNameEn === undefined || row.lastNameEn === undefined)
        continue
      names.set(id, `${row.firstNameEn} ${row.lastNameEn}`)
    }
    return names
  }
}

export class FakeOrganizationPort implements OrganizationPort {
  /** Organizations the port knows, keyed by id. */
  organizations = new Map<string, { id: string; timeZone: string | null }>()

  addOrganization(id: string, timeZone: string | null): this {
    this.organizations.set(id, { id, timeZone })
    return this
  }

  async findOrganization(
    orgId: string
  ): Promise<{ id: string; timeZone: string | null } | null> {
    const row = this.organizations.get(orgId)
    return row ? { ...row } : null
  }
}

export class FakeSettlementSourcePort implements SettlementSourcePort {
  /** Leave types the port knows, as "orgId/leaveTypeId". */
  leaveTypes = new Set<string>()
  /** Loans: id -> { orgId, outstandingMinor }. */
  loans = new Map<string, { orgId: string; outstandingMinor: string }>()
  /** Advances: id -> { orgId, outstandingMinor }. */
  advances = new Map<string, { orgId: string; outstandingMinor: string }>()

  addLeaveType(orgId: string, leaveTypeId: string): this {
    this.leaveTypes.add(`${orgId}/${leaveTypeId}`)
    return this
  }

  addLoan(orgId: string, loanId: string, outstandingMinor: string): this {
    this.loans.set(loanId, { orgId, outstandingMinor })
    return this
  }

  addAdvance(orgId: string, advanceId: string, outstandingMinor: string): this {
    this.advances.set(advanceId, { orgId, outstandingMinor })
    return this
  }

  async findLeaveType(
    orgId: string,
    leaveTypeId: string
  ): Promise<{ id: string } | null> {
    return this.leaveTypes.has(`${orgId}/${leaveTypeId}`)
      ? { id: leaveTypeId }
      : null
  }

  async findLoan(
    orgId: string,
    loanId: string
  ): Promise<{ id: string; outstandingMinor: string } | null> {
    const row = this.loans.get(loanId)
    if (!row || row.orgId !== orgId) return null
    return { id: loanId, outstandingMinor: row.outstandingMinor }
  }

  async findAdvance(
    orgId: string,
    advanceId: string
  ): Promise<{ id: string; outstandingMinor: string } | null> {
    const row = this.advances.get(advanceId)
    if (!row || row.orgId !== orgId) return null
    return { id: advanceId, outstandingMinor: row.outstandingMinor }
  }
}

export class FakeScopeResolver implements OnboardingScopeResolver {
  scope: OnboardingScope = "all"
  userIds: string[] = []
  employeeId: string | null = null

  async resolve(
    actorId: string,
    _orgId: string
  ): Promise<{
    scope: OnboardingScope
    userIds: string[]
    employeeId: string | null
  }> {
    return {
      scope: this.scope,
      userIds:
        this.scope === "all"
          ? []
          : this.userIds.length > 0
            ? this.userIds
            : [actorId],
      employeeId: this.employeeId,
    }
  }
}

export class FakeClock implements Clock {
  nowValue: Date = ONBOARDING_TEST_NOW

  setNow(now: Date): this {
    this.nowValue = now
    return this
  }

  now(): Date {
    return this.nowValue
  }
}

/* ------------------------------------------------------- deps for the spec */

export interface FakeOnboardingDeps {
  deps: OnboardingServiceDeps
  templateRepository: ReturnType<typeof createFakeChecklistTemplateRepository>
  templateItemRepository: ReturnType<
    typeof createFakeChecklistTemplateItemRepository
  >
  instanceRepository: ReturnType<typeof createFakeChecklistInstanceRepository>
  instanceItemRepository: ReturnType<
    typeof createFakeChecklistInstanceItemRepository
  >
  handoverRepository: ReturnType<typeof createFakeAssetHandoverRepository>
  settlementRepository: ReturnType<typeof createFakeFinalSettlementRepository>
  settlementLineRepository: ReturnType<
    typeof createFakeFinalSettlementLineRepository
  >
  permissions: FakePermissionChecker
  activityLog: FakeActivityLog
  modules: FakeModuleGate
  employee: FakeEmployeePort
  organization: FakeOrganizationPort
  sources: FakeSettlementSourcePort
  scope: FakeScopeResolver
  clock: FakeClock
}

export function createFakeOnboardingDeps(
  initial: {
    templates?: HrChecklistTemplate[]
    templateItems?: HrChecklistTemplateItem[]
    instances?: HrChecklistInstance[]
    instanceItems?: HrChecklistInstanceItem[]
    handovers?: HrAssetHandover[]
    settlements?: HrFinalSettlement[]
    settlementLines?: HrFinalSettlementLine[]
  } = {}
): FakeOnboardingDeps {
  // One shared backing map per table: the instance repo reads the
  // template rows for the type join, and the instance-item repo reads
  // the instance rows for the my-tasks join. The factories take the
  // live `rows` map of the owning fake, so inserts through any fake
  // land in the shared map and cross-repo reads stay correct.
  const templates = createFakeChecklistTemplateRepository(
    initial.templates ?? []
  )
  const templateItems = createFakeChecklistTemplateItemRepository(
    initial.templateItems ?? []
  )
  const instances = createFakeChecklistInstanceRepository(
    initial.instances ?? [],
    templates.rows
  )
  const instanceItems = createFakeChecklistInstanceItemRepository(
    initial.instanceItems ?? [],
    instances.rows
  )
  const handovers = createFakeAssetHandoverRepository(initial.handovers ?? [])
  const settlements = createFakeFinalSettlementRepository(
    initial.settlements ?? []
  )
  const settlementLines = createFakeFinalSettlementLineRepository(
    initial.settlementLines ?? []
  )

  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const employee = new FakeEmployeePort()
  const organization = new FakeOrganizationPort()
  const sources = new FakeSettlementSourcePort()
  const scope = new FakeScopeResolver()
  const clock = new FakeClock()

  const deps: OnboardingServiceDeps = {
    templates,
    templateItems,
    instances,
    instanceItems,
    handovers,
    settlements,
    settlementLines,
    permissions,
    activityLog,
    modules,
    employee,
    organization,
    sources,
    scope,
    clock,
  }

  return {
    deps,
    templateRepository: templates,
    templateItemRepository: templateItems,
    instanceRepository: instances,
    instanceItemRepository: instanceItems,
    handoverRepository: handovers,
    settlementRepository: settlements,
    settlementLineRepository: settlementLines,
    permissions,
    activityLog,
    modules,
    employee,
    organization,
    sources,
    scope,
    clock,
  }
}

/** A Result the spec can assert on without importing @avuny/utils types. */
export type SpecResult<T, E extends string> = Result<T, E>
