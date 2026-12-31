import type { WarehouseUsage } from "./warehouse-usage.js"

/**
 * The B2 branch-ownership rule (#659), stated where the guard will read it.
 *
 * Owner decision 7474678001 (7 Dec 2026) settles it: a physical warehouse belongs to exactly one
 * operational branch, every virtual warehouse stays branch-neutral, TRANSIT always keeps a null
 * branch and is a system-only transfer location rather than an ordinary warehouse choice, and a
 * physical warehouse's branch becomes **immutable once posted history exists**.
 *
 * The rule is not a second query. `WarehouseUsageRegistry` (`./warehouse-usage.ts`) already
 * answers "has stock / has open documents / is referenced by anything at all" from each owning
 * module's provider, refuses rather than guessing when a provider fails (#944), and is the thing
 * the warehouse service already calls before deactivation or deletion. The branch guard reads the
 * same answer, because a second definition of "has history" is exactly the class of defect that
 * lets a rule hold in one place and be enforced in none.
 *
 * What this function deliberately is: pure, so it can be asserted without a database, and narrow,
 * so the reason it returns is the one the API will name. The wiring - refusing the write with
 * that reason once `branch_id` exists - waits on the operational-branches table (B0 #657).
 */
export type BranchAssignmentRefusal = "WAREHOUSE_BRANCH_IMMUTABLE"

export interface BranchAssignmentDecision {
  allowed: boolean
  /** Present only when the assignment is refused, so a caller cannot read a reason for a pass. */
  reason?: BranchAssignmentRefusal
}

/**
 * May this warehouse's branch be set or changed right now?
 *
 * `isReferenced` is the registry's own "referenced by anything at all: history, documents,
 * per-warehouse item settings". Stock alone would miss a warehouse that has posted movements but
 * no balance today, which is the common shape of a warehouse emptied last month; open documents
 * alone would miss a closed period. The registry unions them, so this reads the union.
 */
export function branchAssignmentDecision(
  usage: WarehouseUsage
): BranchAssignmentDecision {
  if (usage.isReferenced) return { allowed: false, reason: "WAREHOUSE_BRANCH_IMMUTABLE" }
  return { allowed: true }
}

/**
 * The same rule for a brand-new warehouse: its first branch assignment is always allowed, because
 * a warehouse with no history cannot have posted anything under another branch.
 */
export function initialBranchAssignmentDecision(): BranchAssignmentDecision {
  return { allowed: true }
}
