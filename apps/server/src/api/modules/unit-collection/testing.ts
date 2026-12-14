import type {
  ActivityLog,
  ActivityLogEntry,
  ItemTransactionsPort,
  UnitCollectionPlanFeatures,
} from "./unit-collection.types.js"

export class DummyUnitCollectionPlanFeatures implements UnitCollectionPlanFeatures {
  constructor(private readonly allowed = true) {}
  async has(): Promise<boolean> {
    return this.allowed
  }
}

export class DummyUnitCollectionActivityLog implements ActivityLog {
  readonly entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

/** Nothing has a transaction unless a test says so. */
export class DummyItemTransactions implements ItemTransactionsPort {
  constructor(private readonly withTransactions: readonly string[] = []) {}
  async hasAnyTransaction(_orgId: string, itemId: string): Promise<boolean> {
    return this.withTransactions.includes(itemId)
  }
  async hasAnyTransactionForItems(_orgId: string, itemIds: readonly string[]): Promise<boolean> {
    return itemIds.some((itemId) => this.withTransactions.includes(itemId))
  }
}

export { DummyPermissionChecker } from "../role/index.js"

