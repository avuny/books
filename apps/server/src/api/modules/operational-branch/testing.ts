import { vi } from "vitest"
import type { OperationalBranch, Tx } from "@avuny/db"
import { createOperationalBranchBlockerRegistry } from "./operational-branch.blockers.js"
import { createOperationalBranchService } from "./operational-branch.service.js"
import { createOperationalBranchUsageRegistry } from "./operational-branch.usage.js"
import type { OperationalBranchRepository } from "./operational-branch.types.js"
import type { OperationalBranchBlockerRegistry } from "./operational-branch.blockers.js"
import type { OperationalBranchUsageRegistry } from "./operational-branch.usage.js"

export const ORG = "00000000-0000-4000-8000-000000000001"
export const ACTOR = "00000000-0000-4000-8000-0000000000aa"
export const BRANCH_ID = "00000000-0000-4000-8000-0000000000c1"

export function branchRow(over: Partial<OperationalBranch> = {}): OperationalBranch {
  return {
    id: BRANCH_ID,
    orgId: ORG,
    code: "BR-01",
    nameEn: "Downtown",
    nameAr: "وسط البلد",
    type: "store",
    status: "ACTIVE",
    isDefault: false,
    addressLine: null,
    city: null,
    region: null,
    postalCode: null,
    countryCode: null,
    contactName: null,
    contactPhone: null,
    contactEmail: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...over,
  } as OperationalBranch
}

/**
 * Service wired to a mocked repository, permission checker and audit log.
 * `usage` and `blockers` default to the B1 registries (no usage provider, only the default-branch
 * check); a test passes its own to exercise the rules B2 and B7 will register.
 */
export function setup(
  over: { usage?: OperationalBranchUsageRegistry; blockers?: OperationalBranchBlockerRegistry } = {}
) {
  const tx = {} as Tx
  const repository = {
    transaction: vi.fn(async (fn: (t: Tx) => unknown) => fn(tx)),
    insert: vi.fn(),
    find: vi.fn(),
    findDefault: vi.fn(),
    list: vi.fn(),
    listOptions: vi.fn(),
    update: vi.fn(),
    clearDefault: vi.fn(),
    delete: vi.fn(),
  }
  const permissions = { check: vi.fn().mockResolvedValue(true) }
  const activityLog = { record: vi.fn().mockResolvedValue(undefined) }
  const usage = over.usage ?? createOperationalBranchUsageRegistry()
  const blockers = over.blockers ?? createOperationalBranchBlockerRegistry()
  const service = createOperationalBranchService({
    repository: repository as unknown as OperationalBranchRepository,
    permissions,
    activityLog,
    usage,
    blockers,
  })
  return { tx, repository, permissions, activityLog, usage, blockers, service }
}
