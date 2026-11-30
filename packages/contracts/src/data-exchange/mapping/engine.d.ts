import { type Value } from "../transforms/index.js";
import type { MappingDefinition } from "./schema.js";
export interface RowIssue {
    field: string | null;
    code: string;
    severity: "error" | "warning";
    params?: Record<string, unknown>;
}
export interface RefRequest {
    target: string;
    entity: string;
    strategies: string[];
    value: string;
}
export interface MappingResult {
    output: Record<string, Value | undefined>;
    issues: RowIssue[];
    refRequests: RefRequest[];
}
export interface ApplyContext {
    currencyExponent: number;
}
/** Pure: same input, same output, in the browser and on the server (R21). */
export declare function applyMapping(def: MappingDefinition, headers: readonly string[], cells: readonly string[], ctx: ApplyContext): MappingResult;
//# sourceMappingURL=engine.d.ts.map