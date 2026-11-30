import { normalizeArabicDigits } from "./text.js";
import { failStep, okStep } from "./types.js";
export const DATE_FORMATS = ["YYYY-MM-DD", "YYYY/MM/DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD-MM-YYYY", "MM-DD-YYYY", "DD.MM.YYYY", "D/M/YY", "M/D/YY"];
const pad = (n, w = 2) => String(n).padStart(w, "0");
function valid(y, m, d) {
    if (m < 1 || m > 12 || d < 1)
        return false;
    const dim = [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return d <= dim[m - 1];
}
/** Days since 1899-12-30 (Excel 1900 system, with the leap-year quirk handled for dates after 1900-03-01). */
export function excelSerialToIso(serial) {
    if (!Number.isFinite(serial) || serial < 1 || serial > 2958465)
        return null;
    const ms = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000;
    const d = new Date(ms);
    return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
/** Parses `text` with one explicit format. Returns ISO YYYY-MM-DD or null. Two-digit years: below `pivot` is 20xx, else 19xx. */
export function parseDateWithFormat(text, format, pivot = 70) {
    const s = normalizeArabicDigits(text.trim());
    const tokens = format.match(/YYYY|YY|MM|M|DD|D/g);
    if (!tokens)
        return null;
    const sepRe = format.replace(/YYYY|YY|MM|M|DD|D/g, "\u0000");
    const pattern = sepRe
        .split("\u0000")
        .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .reduce((acc, part, i) => acc + part + (tokens[i] ? (tokens[i] === "YYYY" ? "(\\d{4})" : tokens[i].length === 2 && tokens[i] !== "YY" ? "(\\d{1,2})" : "(\\d{1,2})") : ""), "");
    const m = new RegExp(`^${pattern}$`).exec(s);
    if (!m)
        return null;
    let y = 0;
    let mo = 0;
    let d = 0;
    tokens.forEach((t, i) => {
        const n = Number(m[i + 1]);
        if (t === "YYYY")
            y = n;
        else if (t === "YY")
            y = n < pivot ? 2000 + n : 1900 + n;
        else if (t[0] === "M")
            mo = n;
        else
            d = n;
    });
    return valid(y, mo, d) ? `${pad(y, 4)}-${pad(mo)}-${pad(d)}` : null;
}
/**
 * For R13: which formats read every sample, and whether more than one does with different results
 * (so the user must confirm). Only formats in `candidates` are tried.
 */
export function detectDateFormat(samples, candidates = DATE_FORMATS) {
    const filled = samples.map((s) => s.trim()).filter((s) => s !== "");
    if (filled.length === 0)
        return { matching: [], ambiguous: false };
    const matching = candidates.filter((f) => filled.every((s) => parseDateWithFormat(s, f) !== null));
    const ambiguous = matching.length > 1 &&
        filled.some((s) => new Set(matching.map((f) => parseDateWithFormat(s, f))).size > 1);
    return { matching, ambiguous };
}
export const DATE_STEP_NAMES = ["toDate", "toDateTime", "addDays", "dateParts"];
/**
 * Date steps. `toDate` needs explicit `formats` (no guessing at row time) and accepts Excel serials when
 * `excelSerial` is true. Output is ISO text. There is no "now".
 */
export function runDateStep(fn, input, args) {
    if (input === null || input === "")
        return okStep(null);
    if (Array.isArray(input) || typeof input === "boolean")
        return failStep("IMPORT_STEP_TYPE");
    const text = String(input);
    switch (fn) {
        case "toDate":
        case "toDateTime": {
            const formats = Array.isArray(args.formats) ? args.formats.filter((f) => typeof f === "string") : [];
            if (formats.length === 0)
                return failStep("IMPORT_STEP_ARGS");
            const pivot = typeof args.pivot === "number" ? args.pivot : 70;
            const results = new Set();
            for (const f of formats) {
                const r = parseDateWithFormat(text, f, pivot);
                if (r)
                    results.add(r);
            }
            if (results.size === 0 && args.excelSerial === true && /^\d+(\.\d+)?$/.test(text)) {
                const r = excelSerialToIso(Number(text));
                if (r)
                    return okStep(r);
            }
            if (results.size === 0)
                return failStep("IMPORT_DATE_INVALID");
            if (results.size > 1)
                return failStep("IMPORT_DATE_AMBIGUOUS");
            return okStep([...results][0]);
        }
        case "addDays": {
            const n = Number(args.days);
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
            if (!Number.isInteger(n) || Math.abs(n) > 36500)
                return failStep("IMPORT_STEP_ARGS");
            if (!m)
                return failStep("IMPORT_DATE_INVALID");
            const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * 86400000);
            return okStep(`${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`);
        }
        case "dateParts": {
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
            if (!m)
                return failStep("IMPORT_DATE_INVALID");
            const part = args.part;
            return part === "year" ? okStep(m[1]) : part === "month" ? okStep(String(+m[2])) : part === "day" ? okStep(String(+m[3])) : failStep("IMPORT_STEP_ARGS");
        }
    }
    return failStep("IMPORT_STEP_ARGS");
}
