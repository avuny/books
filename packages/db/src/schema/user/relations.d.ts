export declare const usersRelations: import("drizzle-orm").Relations<"users", {
    identifiers: import("drizzle-orm").Many<"user_identifiers">;
    sessions: import("drizzle-orm").Many<"sessions">;
}>;
export declare const userIdentifiersRelations: import("drizzle-orm").Relations<"user_identifiers", {
    user: import("drizzle-orm").One<"users", true>;
}>;
export declare const sessionsRelations: import("drizzle-orm").Relations<"sessions", {
    user: import("drizzle-orm").One<"users", true>;
}>;
export declare const otpsRelations: import("drizzle-orm").Relations<"otps", {
    user: import("drizzle-orm").One<"users", false>;
}>;
export declare const auditEventsRelations: import("drizzle-orm").Relations<"audit_events", {
    actor: import("drizzle-orm").One<"users", false>;
    subject: import("drizzle-orm").One<"users", false>;
}>;
//# sourceMappingURL=relations.d.ts.map