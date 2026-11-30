import { normalizeArabicDigits } from "./text.js";
import { failStep, okStep } from "./types.js";
/**
 * Exact decimal text: "-1234.50". Handles currency symbols, parentheses and trailing minus
 * negatives, Arabic digits, and the chosen separators. Never uses floating point.
 */
export function parseDecimalText(raw, fmt) {
    let s = normalizeArabicDigits(raw).trim();
    if (s === "")
        return null;
    let negative = false;
    if (/^\(.*\)$/.test(s)) {
        negative = true;
        s = s.slice(1, -1);
    }
    s = s.replace(/[\s\u00a0]*(EGP|USD|EUR|SAR|AED|GBP|[$€£]|ج\.م|ر\.س|د\.إ)[\s\u00a0]*/gi, "");
    if (/-$/.test(s)) {
        negative = !negative;
        s = s.slice(0, -1);
    }
    if (s.startsWith("-")) {
        negative = !negative;
        s = s.slice(1);
    }
    else if (s.startsWith("+"))
        s = s.slice(1);
    if (fmt.thousands)
        s = s.split(fmt.thousands === " " ? /[ \u00a0]/ : fmt.thousands).join("");
    if (fmt.decimalSeparator === ",")
        s = s.replace(",", ".");
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s))
        return null;
    s = s.replace(/^0+(?=\d)/, "");
    if (s.startsWith("."))
        s = "0" + s;
    if (s.includes("."))
        s = s.replace(/0+$/, "").replace(/\.$/, "");
    if (/^0(\.0*)?$/.test(s))
        return "0";
    return (negative ? "-" : "") + s;
}
/** Decimal text to integer minor units, half up (away from zero), exact. */
export function toMinorUnitsText(dec, exponent) {
    const neg = dec.startsWith("-");
    const body = neg ? dec.slice(1) : dec;
    const [i = "0", f = ""] = body.split(".");
    const padded = (f + "0".repeat(exponent)).slice(0, exponent);
    const roundUp = f.length > exponent && f.charCodeAt(exponent) >= 53; // '5'
    let n = BigInt(i + padded);
    if (roundUp)
        n += 1n;
    return (neg && n !== 0n ? "-" : "") + n.toString();
}
const asText = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);
export const NUMBER_STEP_NAMES = ["toInt", "toDecimal", "toMinorUnits", "toBps", "abs", "negate", "scale", "roundTo"];
function mulDec(a, b) {
    const [ai = "0", af = ""] = a.replace("-", "").split(".");
    const [bi = "0", bf = ""] = b.replace("-", "").split(".");
    const scale = af.length + bf.length;
    const prod = (BigInt(ai + af) * BigInt(bi + bf)).toString().padStart(scale + 1, "0");
    const int = prod.slice(0, prod.length - scale) || "0";
    const frac = prod.slice(prod.length - scale).replace(/0+$/, "");
    const neg = a.startsWith("-") !== b.startsWith("-");
    const out = frac ? `${int}.${frac}` : int;
    return neg && out !== "0" ? "-" + out : out;
}
function roundText(dec, places) {
    const minor = toMinorUnitsText(dec, places);
    const neg = minor.startsWith("-");
    const digits = (neg ? minor.slice(1) : minor).padStart(places + 1, "0");
    const int = digits.slice(0, digits.length - places);
    const frac = digits.slice(digits.length - places);
    const out = places > 0 ? `${int}.${frac}` : int;
    return neg && /[1-9]/.test(out) ? "-" + out : out;
}
/** Number steps. Results are exact decimal text (or integer minor units as text) so no precision is lost. */
export function runNumberStep(fn, input, args, fmt, ctx) {
    if (input === null || input === "")
        return okStep(null);
    const text = asText(input);
    if (text === null)
        return failStep("IMPORT_STEP_TYPE");
    const dec = parseDecimalText(text, fmt);
    if (dec === null)
        return failStep("IMPORT_NUMBER_INVALID");
    switch (fn) {
        case "toInt":
            return /^-?\d+$/.test(dec) ? okStep(dec) : failStep("IMPORT_NUMBER_INVALID");
        case "toDecimal":
            return okStep(dec);
        case "toMinorUnits":
            return okStep(toMinorUnitsText(dec, ctx.currencyExponent));
        case "toBps": {
            // percent to basis points: 14.5 -> 1450, rounded half up
            return okStep(toMinorUnitsText(dec, 2));
        }
        case "abs":
            return okStep(dec.replace("-", ""));
        case "negate":
            return okStep(dec === "0" ? "0" : dec.startsWith("-") ? dec.slice(1) : "-" + dec);
        case "scale": {
            const f = typeof args.factor === "string" || typeof args.factor === "number" ? parseDecimalText(String(args.factor), { decimalSeparator: ".", thousands: "" }) : null;
            return f === null ? failStep("IMPORT_STEP_ARGS") : okStep(mulDec(dec, f));
        }
        case "roundTo": {
            const p = Number(args.places);
            return Number.isInteger(p) && p >= 0 && p <= 8 ? okStep(roundText(dec, p)) : failStep("IMPORT_STEP_ARGS");
        }
    }
    return failStep("IMPORT_STEP_ARGS");
}
