import type { UnitType } from "./constants.js"

export interface SystemUnitDefinition {
    name: string
    nameAr: string
    symbol: string
    type: UnitType
}

const unit = (
    type: UnitType,
    name: string,
    nameAr: string,
    symbol: string
): SystemUnitDefinition => ({ name, nameAr, symbol, type })

/**
 * Global units, synced by a `seed:units` script (upsert by `symbol`).
 * The symbol is the identity: changing one creates a new unit, so treat it as a stable key.
 * Add new ones freely; removing one here never deletes it from the database.
 * Symbols are unique case-sensitively ("m" meter, "mL" milliliter, "L" liter).
 */
export const SYSTEM_UNITS: readonly SystemUnitDefinition[] = [
    // count
    unit("count", "Piece", "قطعة", "pc"),
    unit("count", "Pair", "زوج", "pr"),
    unit("count", "Dozen", "دستة", "doz"),
    unit("count", "Box", "صندوق", "box"),
    unit("count", "Pack", "عبوة", "pack"),
    unit("count", "Carton", "كرتون", "ctn"),
    unit("count", "Bag", "كيس", "bag"),
    unit("count", "Roll", "لفة", "roll"),
    unit("count", "Set", "مجموعة", "set"),
    // weight
    unit("weight", "Kilogram", "كيلوغرام", "kg"),
    unit("weight", "Gram", "غرام", "g"),
    unit("weight", "Milligram", "ملليغرام", "mg"),
    unit("weight", "Ton", "طن", "t"), // metric ton
    unit("weight", "Pound", "رطل", "lb"),
    unit("weight", "Ounce", "أونصة", "oz"),
    // length
    unit("length", "Meter", "متر", "m"),
    unit("length", "Centimeter", "سنتيمتر", "cm"),
    unit("length", "Millimeter", "ملليمتر", "mm"),
    unit("length", "Kilometer", "كيلومتر", "km"),
    unit("length", "Inch", "بوصة", "in"),
    unit("length", "Foot", "قدم", "ft"),
    unit("length", "Yard", "ياردة", "yd"),
    // area
    unit("area", "Square meter", "متر مربع", "m²"),
    unit("area", "Square centimeter", "سنتيمتر مربع", "cm²"),
    unit("area", "Square foot", "قدم مربع", "ft²"),
    // volume
    unit("volume", "Liter", "لتر", "L"),
    unit("volume", "Milliliter", "ملليلتر", "mL"),
    unit("volume", "Cubic meter", "متر مكعب", "m³"),
    unit("volume", "Gallon", "غالون", "gal"),
]