import { describe, expect, it } from "vitest";
import { IMPORT_JOB_FINAL_STATUSES, IMPORT_JOB_STATUSES, IMPORT_JOB_TRANSITIONS, } from "./constants.js";
describe("import job transitions", () => {
    it("defines transitions for every status and only to known statuses", () => {
        for (const s of IMPORT_JOB_STATUSES) {
            expect(IMPORT_JOB_TRANSITIONS[s]).toBeDefined();
            for (const to of IMPORT_JOB_TRANSITIONS[s])
                expect(IMPORT_JOB_STATUSES).toContain(to);
        }
    });
    it("final statuses never lead to a new run, except a retry of finished work", () => {
        for (const s of IMPORT_JOB_FINAL_STATUSES) {
            const next = IMPORT_JOB_TRANSITIONS[s];
            expect(next.every((t) => t === "PROCESSING")).toBe(true);
        }
        expect(IMPORT_JOB_TRANSITIONS.CANCELLED).toEqual([]);
        expect(IMPORT_JOB_TRANSITIONS.EXPIRED).toEqual([]);
    });
    it("only READY, PAUSED or a failed or partly failed job can start processing", () => {
        const into = IMPORT_JOB_STATUSES.filter((s) => IMPORT_JOB_TRANSITIONS[s].includes("PROCESSING"));
        expect(into.sort()).toEqual(["COMPLETED_WITH_ERRORS", "FAILED", "PAUSED", "READY"].sort());
    });
});
