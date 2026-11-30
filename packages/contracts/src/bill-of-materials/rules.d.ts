/**
 * SPEC R8: a BOM may not need its own output item, directly or through other ACTIVE BOMs.
 * `componentsOf` maps an item id to the component item ids of ALL its active BOMs
 * (not just the default). Returns the chain of item ids from the output item back to
 * itself when a cycle exists, null otherwise. Depth is capped at BOM_CYCLE_MAX_DEPTH.
 */
export declare function findBomCycle(componentsOf: ReadonlyMap<string, readonly string[]>, outputItemId: string, maxDepth?: number): string[] | null;
/**
 * SPEC R10: when a cost line carries both quantity and rate, the amount must equal their
 * product rounded half up to whole minor units. Returns the expected amount, or null when
 * quantity is not a valid non-negative decimal.
 */
export declare function expectedCostLineAmountMinor(quantity: string, rateMinor: string): string | null;
//# sourceMappingURL=rules.d.ts.map