import { describe, expect, it } from "vitest";
import { OPPORTUNITY_AUDIT_EVENTS, OPPORTUNITY_OPEN_STAGES, OPPORTUNITY_STAGES, } from "./constants.js";
import { OpportunityErrorCode } from "./errors.js";
describe("opportunity constants (CT-ENUM)", () => {
    it("defines the opportunity stage lifecycle", () => {
        expect(OPPORTUNITY_STAGES).toEqual([
            "PROSPECTING",
            "QUALIFICATION",
            "PROPOSAL",
            "NEGOTIATION",
            "WON",
            "LOST",
        ]);
        expect(OPPORTUNITY_OPEN_STAGES).toEqual([
            "PROSPECTING",
            "QUALIFICATION",
            "PROPOSAL",
            "NEGOTIATION",
        ]);
    });
    it("defines opportunity error codes where keys equal values", () => {
        expect(Object.keys(OpportunityErrorCode).length).toBe(9);
        for (const [key, value] of Object.entries(OpportunityErrorCode)) {
            expect(key).toBe(value);
        }
        expect(OpportunityErrorCode.CRM_OPPORTUNITY_NOT_FOUND).toBe("CRM_OPPORTUNITY_NOT_FOUND");
        expect(OpportunityErrorCode.CRM_INVALID_TRANSITION).toBe("CRM_INVALID_TRANSITION");
        expect(OpportunityErrorCode.CRM_WIN_REQUIRES_CONVERTED_PARTY).toBe("CRM_WIN_REQUIRES_CONVERTED_PARTY");
        expect(OpportunityErrorCode.CRM_LOST_REASON_REQUIRED).toBe("CRM_LOST_REASON_REQUIRED");
        expect(OpportunityErrorCode.CRM_AMOUNT_INVALID).toBe("CRM_AMOUNT_INVALID");
        expect(OpportunityErrorCode.CRM_MODULE_DISABLED).toBe("CRM_MODULE_DISABLED");
    });
    it("defines one audit event per lifecycle action (DEAL-R8)", () => {
        expect(OPPORTUNITY_AUDIT_EVENTS).toEqual({
            CREATED: "opportunity.created",
            UPDATED: "opportunity.updated",
            ADVANCED: "opportunity.advanced",
            WON: "opportunity.won",
            LOST: "opportunity.lost",
            REOPENED: "opportunity.reopened",
            DELETED: "opportunity.deleted",
        });
    });
});
