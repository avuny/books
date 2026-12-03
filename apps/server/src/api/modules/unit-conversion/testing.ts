import type { ActivityLog, ActivityLogEntry } from "./unit-conversion.types.js"

export class DummyUnitConversionActivityLog implements ActivityLog {
  readonly entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

export { DummyPermissionChecker } from "../role/index.js"
