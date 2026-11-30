import { STOCK_MOVEMENT_QUANTITY_REGEX } from "./constants.js";
import { StockMovementErrorCode as Err } from "./errors.js";
const parse = (s) => {
    const negative = s.startsWith("-");
    const [int = "0", frac = ""] = (negative ? s.slice(1) : s).split(".");
    const n = BigInt(int + frac);
    return { n: negative ? -n : n, scale: frac.length };
};
const align = (a, b) => {
    const scale = Math.max(a.scale, b.scale);
    const lift = (p) => p.n * 10n ** BigInt(scale - p.scale);
    return { x: lift(a), y: lift(b), scale };
};
const format = (n, scale) => {
    const negative = n < 0n;
    const digits = (negative ? -n : n).toString().padStart(scale + 1, "0");
    const body = scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
    return negative ? `-${body}` : body;
};
export const compareDecimal = (a, b) => {
    const { x, y } = align(parse(a), parse(b));
    return x < y ? -1 : x > y ? 1 : 0;
};
export const addDecimal = (a, b) => {
    const { x, y, scale } = align(parse(a), parse(b));
    return format(x + y, scale);
};
export const negateDecimal = (a) => {
    const p = parse(a);
    return format(-p.n, p.scale);
};
export const isPositiveQuantity = (q) => STOCK_MOVEMENT_QUANTITY_REGEX.test(q);
/** Key of one stock balance row: a location, an item and (for batch-tracked items) a batch. */
export const balanceKey = (locationId, itemId, batchId) => `${locationId}:${itemId}:${batchId ?? ""}`;
const SIDES = {
    opening: { from: { role: "adjustment" }, to: { intent: "receive" } },
    purchase: { from: { role: "supplier" }, to: { intent: "receive" } },
    purchase_return: { from: { intent: "issue" }, to: { role: "supplier" } },
    sale: { from: { intent: "issue" }, to: { role: "customer" } },
    sale_return: { from: { role: "customer" }, to: { intent: "receive" } },
    transfer: { from: { intent: "move_out" }, to: { intent: "move_in" } },
    assembly_consume: { from: { intent: "issue" }, to: { role: "production" } },
    assembly_produce: { from: { role: "production" }, to: { intent: "receive" } },
};
const resolveSide = (side, given, system) => {
    if ("role" in side) {
        if (given !== null)
            return Err.STOCK_MOVEMENT_INVALID_SIDES; // the system owns this side
        const id = system[side.role];
        return id ? { id, intent: null } : Err.STOCK_MOVEMENT_SYSTEM_LOCATION_MISSING;
    }
    return given ? { id: given, intent: side.intent } : Err.STOCK_MOVEMENT_INVALID_SIDES;
};
/**
 * Turns what the caller supplied into the two real locations of a movement line.
 * - adjustment: exactly one side is given (gain = to, loss = from); the other is the ADJUSTMENT location.
 * - every other type: the counterparty side must be omitted and is filled from the system locations.
 * - from and to can never be the same location.
 */
export function resolveSides(type, line, system) {
    const from = line.fromLocationId ?? null;
    const to = line.toLocationId ?? null;
    let fromSide;
    let toSide;
    if (type === "adjustment") {
        if ((from === null) === (to === null))
            return { ok: false, error: Err.STOCK_MOVEMENT_INVALID_SIDES };
        fromSide = from === null ? { role: "adjustment" } : { intent: "adjust" };
        toSide = to === null ? { role: "adjustment" } : { intent: "adjust" };
    }
    else {
        fromSide = SIDES[type].from;
        toSide = SIDES[type].to;
    }
    const f = resolveSide(fromSide, from, system);
    if (typeof f === "string")
        return { ok: false, error: f };
    const t = resolveSide(toSide, to, system);
    if (typeof t === "string")
        return { ok: false, error: t };
    if (f.id === t.id)
        return { ok: false, error: Err.STOCK_MOVEMENT_SAME_LOCATION };
    return {
        ok: true,
        value: { fromLocationId: f.id, toLocationId: t.id, fromIntent: f.intent, toIntent: t.intent },
    };
}
