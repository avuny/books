import { describe, expect, it } from "vitest";
import { LEAD_AUDIT_EVENTS, LEAD_SOURCES, LEAD_STATUSES, } from "./constants.js";
import { LeadErrorCode } from "./errors.js";
describe("lead constants (CT-ENUM)", () => {
    it("defines the lead status lifecycle and sources", () => {
        expect(LEAD_STATUSES).toEqual([
            "NEW",
            "CONTACTED",
            "QUALIFIED",
            "DISQUALIFIED",
            "CONVERTED",
        ]);
        expect(LEAD_SOURCES).toEqual([
            "WEBSITE",
            "REFERRAL",
            "WALK_IN",
            "PHONE",
            "SOCIAL",
            "EVENT",
            "OTHER",
        ]);
    });
    it("defines lead error codes where keys equal values", () => {
        expect(Object.keys(LeadErrorCode).length).toBe(8);
        for (const [key, value] of Object.entries(LeadErrorCode)) {
            expect(key).toBe(value);
        }
        expect(LeadErrorCode.CRM_LEAD_NOT_FOUND).toBe("CRM_LEAD_NOT_FOUND");
        expect(LeadErrorCode.CRM_INVALID_TRANSITION).toBe("CRM_INVALID_TRANSITION");
        expect(LeadErrorCode.CRM_LEAD_ALREADY_CONVERTED).toBe("CRM_LEAD_ALREADY_CONVERTED");
        expect(LeadErrorCode.CRM_CONVERSION_REQUIRES_QUALIFIED).toBe("CRM_CONVERSION_REQUIRES_QUALIFIED");
        expect(LeadErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE).toBe("CRM_PARTY_ROLE_NOT_ACTIVE");
        expect(LeadErrorCode.CRM_PARTY_NOT_FOUND).toBe("CRM_PARTY_NOT_FOUND");
        expect(LeadErrorCode.CRM_DISQUALIFY_REASON_REQUIRED).toBe("CRM_DISQUALIFY_REASON_REQUIRED");
        expect(LeadErrorCode.CRM_MODULE_DISABLED).toBe("CRM_MODULE_DISABLED");
    });
    it("defines one audit event per lifecycle action (LEAD-R10)", () => {
        expect(LEAD_AUDIT_EVENTS).toEqual({
            CREATED: "lead.created",
            UPDATED: "lead.updated",
            QUALIFIED: "lead.qualified",
            DISQUALIFIED: "lead.disqualified",
            CONVERTED: "lead.converted",
            REOPENED: "lead.reopened",
            DELETED: "lead.deleted",
        });
    });
});
