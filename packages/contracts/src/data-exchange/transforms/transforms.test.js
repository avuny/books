import { describe, expect, it } from "vitest";
import { detectDateFormat, parseDateWithFormat, parseDecimalText, runStep, toMinorUnitsText } from "./index.js";
const rt = (over = {}) => ({
    numberFormat: { decimalSeparator: ".", thousands: ",", ...over },
    ctx: {
        currencyExponent: 2,
        valueMaps: {
            status: { entries: { Active: "ACTIVE", "غير نشط": "INACTIVE" }, onMissing: "error" },
            keep: { entries: { a: "A" }, onMissing: "keep" },
            fb: { entries: { a: "A" }, onMissing: "fallback", fallback: "OTHER" },
        },
    },
});
const run = (fn, v, args, r = rt()) => runStep(fn, v, args, r);
const val = (r) => (r.ok ? r.value : `ERR:${r.code}`);
describe("text", () => {
    it.each([
        ["trim", "  a ", "a"],
        ["collapseSpaces", " a   b ", "a b"],
        ["upper", "abc", "ABC"],
        ["title", "john o'neil-smith", "John O'Neil-Smith"],
        ["stripDiacritics", "Café", "Cafe"],
        ["normalizeArabicDigits", "١٢٣٫٥", "123.5"],
    ])("%s", (fn, input, out) => expect(val(run(fn, input))).toBe(out));
    it("never strips Arabic marks", () => expect(val(run("stripDiacritics", "مُحَمَّد"))).toBe("مُحَمَّد"));
    it("normalizeIdentifier", () => expect(val(run("normalizeIdentifier", "ab-12 c", { case: "upper" }))).toBe("AB12C"));
    it("substring, prefix, suffix, literal replace", () => {
        expect(val(run("substring", "abcdef", { start: 1, length: 3 }))).toBe("bcd");
        expect(val(run("prefix", "x", { value: "A-" }))).toBe("A-x");
        expect(val(run("suffix", "x", { value: "-Z" }))).toBe("x-Z");
        expect(val(run("replace", "a.b.c", { find: ".", with: "-" }))).toBe("a-b-c");
        expect(val(run("replace", "a", { find: "", with: "x" }))).toBe("ERR:IMPORT_STEP_ARGS");
    });
    it("null passes through", () => expect(val(run("trim", null))).toBeNull());
});
describe("numbers", () => {
    it.each([
        ["1,234.50", "1234.5"],
        ["(1,234.50)", "-1234.5"],
        ["1,234.50-", "-1234.5"],
        ["$ 99", "99"],
        ["EGP 10.25", "10.25"],
        ["١٢٣٫٥", "123.5"],
        ["-0.00", "0"],
        ["007", "7"],
        [".5", "0.5"],
    ])("toDecimal %s", (input, out) => expect(val(run("toDecimal", input))).toBe(out));
    it("European separators", () => {
        expect(val(run("toDecimal", "1.234,50", undefined, rt({ decimalSeparator: ",", thousands: "." })))).toBe("1234.5");
        expect(val(run("toDecimal", "1 234,5", undefined, rt({ decimalSeparator: ",", thousands: " " })))).toBe("1234.5");
    });
    it("rejects garbage", () => {
        expect(val(run("toDecimal", "12a"))).toBe("ERR:IMPORT_NUMBER_INVALID");
        expect(val(run("toInt", "1.5"))).toBe("ERR:IMPORT_NUMBER_INVALID");
    });
    it("minor units are exact and round half up", () => {
        expect(toMinorUnitsText("10.005", 2)).toBe("1001");
        expect(toMinorUnitsText("10.004", 2)).toBe("1000");
        expect(toMinorUnitsText("-10.005", 2)).toBe("-1001");
        expect(toMinorUnitsText("0.1", 2)).toBe("10");
        expect(toMinorUnitsText("12345678901234567.89", 2)).toBe("1234567890123456789");
        expect(val(run("toMinorUnits", "1,234.567"))).toBe("123457");
    });
    it("percent to bps, abs, negate, scale, roundTo", () => {
        expect(val(run("toBps", "14.5"))).toBe("1450");
        expect(val(run("abs", "-3.2"))).toBe("3.2");
        expect(val(run("negate", "3"))).toBe("-3");
        expect(val(run("scale", "2.5", { factor: "1.1" }))).toBe("2.75");
        expect(val(run("roundTo", "2.345", { places: 2 }))).toBe("2.35");
        expect(val(run("roundTo", "-2.345", { places: 2 }))).toBe("-2.35");
    });
    it("parseDecimalText never goes through floats", () => expect(parseDecimalText("0.1000000000000000055511", { decimalSeparator: ".", thousands: "," })).toBe("0.1000000000000000055511"));
});
describe("dates", () => {
    it("parses explicit formats and rejects impossible dates", () => {
        expect(parseDateWithFormat("31/12/2026", "DD/MM/YYYY")).toBe("2026-12-31");
        expect(parseDateWithFormat("12/31/2026", "MM/DD/YYYY")).toBe("2026-12-31");
        expect(parseDateWithFormat("31/02/2026", "DD/MM/YYYY")).toBeNull();
        expect(parseDateWithFormat("29/02/2028", "DD/MM/YYYY")).toBe("2028-02-29");
        expect(parseDateWithFormat("٣١/١٢/٢٠٢٦", "DD/MM/YYYY")).toBe("2026-12-31");
    });
    it("two-digit year pivot", () => {
        expect(parseDateWithFormat("1/2/26", "D/M/YY")).toBe("2026-02-01");
        expect(parseDateWithFormat("1/2/85", "D/M/YY")).toBe("1985-02-01");
    });
    it("detects ambiguity (R13)", () => {
        expect(detectDateFormat(["01/02/2026", "03/04/2026"]).ambiguous).toBe(true);
        expect(detectDateFormat(["13/02/2026", "03/04/2026"])).toMatchObject({ matching: ["DD/MM/YYYY"], ambiguous: false });
        expect(detectDateFormat(["2026-01-02"]).matching).toContain("YYYY-MM-DD");
    });
    it("toDate needs formats, reports ambiguity, supports Excel serials", () => {
        expect(val(run("toDate", "01/02/2026"))).toBe("ERR:IMPORT_STEP_ARGS");
        expect(val(run("toDate", "01/02/2026", { formats: ["DD/MM/YYYY", "MM/DD/YYYY"] }))).toBe("ERR:IMPORT_DATE_AMBIGUOUS");
        expect(val(run("toDate", "13/02/2026", { formats: ["DD/MM/YYYY", "MM/DD/YYYY"] }))).toBe("2026-02-13");
        expect(val(run("toDate", "45000", { formats: ["YYYY-MM-DD"], excelSerial: true }))).toBe("2023-03-15");
        expect(val(run("toDate", "x", { formats: ["YYYY-MM-DD"] }))).toBe("ERR:IMPORT_DATE_INVALID");
    });
    it("addDays and dateParts", () => {
        expect(val(run("addDays", "2026-12-31", { days: 1 }))).toBe("2027-01-01");
        expect(val(run("dateParts", "2026-03-09", { part: "month" }))).toBe("3");
    });
});
describe("boolean, maps, splits", () => {
    it("toBool in English and Arabic", () => {
        expect(val(run("toBool", "Yes"))).toBe(true);
        expect(val(run("toBool", "لا"))).toBe(false);
        expect(val(run("toBool", "maybe"))).toBe("ERR:IMPORT_BOOL_INVALID");
    });
    it("valueMap modes", () => {
        expect(val(run("valueMap", "active", { map: "status" }))).toBe("ACTIVE");
        expect(val(run("valueMap", "غير نشط", { map: "status" }))).toBe("INACTIVE");
        expect(val(run("valueMap", "zzz", { map: "status" }))).toBe("ERR:IMPORT_VALUE_UNMAPPED");
        expect(val(run("valueMap", "zzz", { map: "keep" }))).toBe("zzz");
        expect(val(run("valueMap", "zzz", { map: "fb" }))).toBe("OTHER");
        expect(val(run("valueMap", "a", { map: "nope" }))).toBe("ERR:IMPORT_STEP_ARGS");
    });
    it("splitTake, splitToList, pathSplit", () => {
        expect(val(run("splitTake", "a - b", { separator: "-", index: 1 }))).toBe("b");
        expect(val(run("splitToList", "x, y ,,z", { separator: "," }))).toEqual(["x", "y", "z"]);
        expect(val(run("pathSplit", "A:B:C"))).toEqual(["A", "B", "C"]);
    });
    it("assertCurrency and unknown step names", () => {
        expect(val(run("assertCurrency", "egp", { currency: "EGP" }))).toBeNull();
        expect(val(run("assertCurrency", "USD", { currency: "EGP" }))).toBe("ERR:IMPORT_VALUE_UNMAPPED");
        expect(val(run("eval", "1"))).toBe("ERR:IMPORT_STEP_ARGS");
    });
});
