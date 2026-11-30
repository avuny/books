import type { UnitType } from "./constants.js";
export interface SystemUnitDefinition {
    name: string;
    symbol: string;
    type: UnitType;
}
/**
 * Global units, synced by a `seed:units` script (upsert by `symbol`).
 * The symbol is the identity: changing one creates a new unit, so treat it as a stable key.
 * Add new ones freely; removing one here never deletes it from the database.
 * Symbols are unique case-sensitively ("m" meter, "mL" milliliter, "L" liter).
 */
export declare const SYSTEM_UNITS: readonly SystemUnitDefinition[];
//# sourceMappingURL=system-units.d.ts.map