export declare const INVITATION_STATUSES: readonly ["pending", "accepted", "declined", "revoked", "expired"];
/**
 * `identifier` is currently constrained to email in the frontend, but the backend
 * accepts any non-empty string so it can later support phone numbers or usernames
 * without a contract change. The channel is derived by the server from the identifier format.
 */
export declare const INVITATION_IDENTIFIER_MAX_LENGTH = 320;
export declare const INVITATION_TOKEN_MIN_LENGTH = 20;
export declare const INVITATION_TOKEN_MAX_LENGTH = 128;
export declare const INVITATION_DEFAULT_PAGE_SIZE = 20;
export declare const INVITATION_MAX_PAGE_SIZE = 100;
export declare const ORG_INVITATION_AUDIT_EVENTS: {
    readonly CREATED: "organization_invitation.created";
    readonly RESENT: "organization_invitation.resent";
    readonly REVOKED: "organization_invitation.revoked";
    readonly ACCEPTED: "organization_invitation.accepted";
    readonly DECLINED: "organization_invitation.declined";
};
//# sourceMappingURL=constants.d.ts.map