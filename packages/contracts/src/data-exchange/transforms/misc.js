import { failStep, okStep } from "./types.js";
const TRUE_SET = ["true", "yes", "y", "1", "نعم", "صح"];
const FALSE_SET = ["false", "no", "n", "0", "لا", "خطأ"];
export const MISC_STEP_NAMES = ["toBool", "valueMap", "statusMap", "splitTake", "splitToList", "pathSplit", "assertCurrency"];
const toValue = (j) => (typeof j === "string" || typeof j === "number" || typeof j === "boolean" || j === null ? j : JSON.stringify(j));
export function runMiscStep(fn, input, args, ctx) {
    if (input === null || input === "")
        return okStep(null);
    switch (fn) {
        case "toBool": {
            if (typeof input === "boolean")
                return okStep(input);
            if (Array.isArray(input))
                return failStep("IMPORT_STEP_TYPE");
            const t = String(input).trim().toLowerCase();
            const yes = Array.isArray(args.trueValues) ? args.trueValues.map((x) => x.toLowerCase()) : TRUE_SET;
            const no = Array.isArray(args.falseValues) ? args.falseValues.map((x) => x.toLowerCase()) : FALSE_SET;
            return yes.includes(t) ? okStep(true) : no.includes(t) ? okStep(false) : failStep("IMPORT_BOOL_INVALID");
        }
        case "valueMap":
        case "statusMap": {
            if (Array.isArray(input))
                return failStep("IMPORT_STEP_TYPE");
            const map = typeof args.map === "string" ? ctx.valueMaps[args.map] : undefined;
            if (!map)
                return failStep("IMPORT_STEP_ARGS");
            const key = String(input).trim();
            const norm = (s) => (map.caseSensitive ? s : s.toLowerCase());
            const hit = Object.keys(map.entries).find((k) => norm(k) === norm(key));
            if (hit !== undefined)
                return okStep(toValue(map.entries[hit]));
            if (map.onMissing === "keep")
                return okStep(input);
            if (map.onMissing === "fallback")
                return okStep(toValue(map.fallback ?? null));
            return failStep("IMPORT_VALUE_UNMAPPED");
        }
        case "splitTake": {
            if (Array.isArray(input) || typeof args.separator !== "string" || args.separator === "")
                return failStep("IMPORT_STEP_ARGS");
            const i = Number(args.index);
            if (!Number.isInteger(i) || i < 0)
                return failStep("IMPORT_STEP_ARGS");
            return okStep((String(input).split(args.separator)[i] ?? "").trim());
        }
        case "splitToList":
        case "pathSplit": {
            const sep = typeof args.separator === "string" && args.separator !== "" ? args.separator : fn === "pathSplit" ? ":" : ",";
            if (Array.isArray(input))
                return failStep("IMPORT_STEP_TYPE");
            return okStep(String(input)
                .split(sep)
                .map((p) => p.trim())
                .filter((p) => p !== ""));
        }
        case "assertCurrency": {
            if (typeof args.currency !== "string")
                return failStep("IMPORT_STEP_ARGS");
            return String(input).trim().toUpperCase() === args.currency.toUpperCase() ? okStep(null) : failStep("IMPORT_VALUE_UNMAPPED");
        }
    }
    return failStep("IMPORT_STEP_ARGS");
}
