const parse = (s) => {
    const negative = s.startsWith("-");
    const [int = "0", frac = ""] = (negative ? s.slice(1) : s).split(".");
    const n = BigInt((int || "0") + frac);
    return { n: negative ? -n : n, scale: frac.length };
};
const align = (a, b) => {
    const scale = Math.max(a.scale, b.scale);
    const lift = (p) => p.n * 10n ** BigInt(scale - p.scale);
    return { x: lift(a), y: lift(b), scale };
};
const format = (n, scale) => {
    const negative = n < 0n;
    const abs = negative ? -n : n;
    const digits = abs.toString().padStart(scale + 1, "0");
    let body = scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
    if (body.includes("."))
        body = body.replace(/0+$/, "").replace(/\.$/, "");
    return negative && body !== "0" ? `-${body}` : body;
};
export const addQty = (a, b) => {
    const { x, y, scale } = align(parse(a), parse(b));
    return format(x + y, scale);
};
export const subQty = (a, b) => {
    const { x, y, scale } = align(parse(a), parse(b));
    return format(x - y, scale);
};
export const mulQty = (a, b) => {
    const pa = parse(a);
    const pb = parse(b);
    return format(pa.n * pb.n, pa.scale + pb.scale);
};
export const cmpQty = (a, b) => {
    const { x, y } = align(parse(a), parse(b));
    return x < y ? -1 : x > y ? 1 : 0;
};
export const isPositiveQty = (a) => cmpQty(a, "0") === 1;
/* ---------- money ---------- */
/** Gross line amount in minor units: quantity x unit price, rounded half up. */
export function computeLineGross(orderedQty, unitPriceMinor) {
    const { n, scale } = parse(mulQty(orderedQty, unitPriceMinor));
    const divisor = 10n ** BigInt(scale);
    if (scale === 0)
        return n;
    return (n * 2n + divisor) / (divisor * 2n);
}
/** Rounds `numerator / denominator` half up for non-negative values. */
const divRoundHalfUp = (numerator, denominator) => (numerator * 2n + denominator) / (denominator * 2n);
/** A rate in basis points (1 bp = 0.01%, so 1500 = 15%). */
export const RATE_BPS_DENOMINATOR = 10000n;
/** `amount x rate`, rounded half up to a minor unit. */
export const applyRateBps = (amountMinor, rateBps) => divRoundHalfUp(amountMinor * BigInt(rateBps), RATE_BPS_DENOMINATOR);
/**
 * Line math, in order: gross = qty x price; discount = rate of gross when a rate is set,
 * otherwise the fixed amount; net = gross - discount; tax = rate of net; total = net + tax.
 * Each step rounds half up to a minor unit, per line, so header totals are sums of line values.
 */
export function computeLineAmounts(orderedQty, unitPriceMinor, discountMinor, options = {}) {
    const gross = computeLineGross(orderedQty, unitPriceMinor);
    const discount = options.discountRateBps
        ? applyRateBps(gross, options.discountRateBps)
        : BigInt(discountMinor);
    const net = gross - discount;
    const tax = options.taxRateBps && net > 0n ? applyRateBps(net, options.taxRateBps) : 0n;
    return { gross, discount, net, tax, total: net + tax };
}
export function sumLineAmounts(lines) {
    return lines.reduce((acc, l) => ({
        subtotal: acc.subtotal + l.gross,
        discount: acc.discount + l.discount,
        tax: acc.tax + l.tax,
        total: acc.total + l.total,
    }), { subtotal: 0n, discount: 0n, tax: 0n, total: 0n });
}
export const unshippedBaseQty = (l) => subQty(subQty(l.orderedBaseQty, l.cancelledBaseQty), l.shippedBaseQty);
export const inTransitBaseQty = (l) => subQty(l.shippedBaseQty, l.receivedBaseQty);
export const unreceivedBaseQty = (l) => subQty(subQty(l.orderedBaseQty, l.cancelledBaseQty), l.receivedBaseQty);
/**
 * Header status after a posting event (SPEC 3.3 precedence). `current` carries the explicit
 * lifecycle: DRAFT, CLOSED and CANCELLED are never derived away.
 */
export function derivePurchaseOrderStatus(current, lines) {
    if (current === "DRAFT" || current === "CLOSED" || current === "CANCELLED")
        return current;
    const active = lines.filter((l) => isPositiveQty(subQty(l.orderedBaseQty, l.cancelledBaseQty)));
    if (active.length === 0)
        return "CONFIRMED";
    const anyReceived = active.some((l) => isPositiveQty(l.receivedBaseQty));
    const allReceived = active.every((l) => cmpQty(unreceivedBaseQty(l), "0") <= 0);
    if (allReceived)
        return "RECEIVED";
    if (anyReceived)
        return "PARTIALLY_RECEIVED";
    const anyShipped = active.some((l) => isPositiveQty(l.shippedBaseQty));
    if (!anyShipped)
        return "CONFIRMED";
    const anyUnshipped = active.some((l) => isPositiveQty(unshippedBaseQty(l)));
    return anyUnshipped ? "PARTIALLY_SHIPPED" : "IN_TRANSIT";
}
