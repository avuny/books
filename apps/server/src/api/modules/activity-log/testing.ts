// Test-only doubles. Never import from production code.
import type {
  ActivityLog,
  ActivityLogEntry,
  ActivityLogOptions,
} from "./activity-log.port.js"

export class DummyActivityLog implements ActivityLog {
  async log(): Promise<void> {}
}

/** Collects entries so a test can assert what a service logged. */
export class InMemoryActivityLog implements ActivityLog {
  readonly entries: ActivityLogEntry[] = []
  /** Every successful call with its options, for `required`-mode assertions. */
  readonly calls: { entry: ActivityLogEntry; opts?: ActivityLogOptions }[] = []
  /** Set to make the next `log` call throw once, recording nothing. */
  failNext = false
  async log(entry: ActivityLogEntry, opts?: ActivityLogOptions): Promise<void> {
    if (this.failNext) {
      this.failNext = false
      throw new Error("InMemoryActivityLog: failNext")
    }
    this.entries.push(entry)
    this.calls.push({ entry, opts })
  }
}
