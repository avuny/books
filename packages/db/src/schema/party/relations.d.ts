export declare const partiesRelations: import("drizzle-orm").Relations<"parties", {
    roles: import("drizzle-orm").Many<"party_roles">;
    emails: import("drizzle-orm").Many<"party_emails">;
    phones: import("drizzle-orm").Many<"party_phones">;
    addresses: import("drizzle-orm").Many<"party_addresses">;
}>;
export declare const partyRolesRelations: import("drizzle-orm").Relations<"party_roles", {
    party: import("drizzle-orm").One<"parties", true>;
}>;
export declare const partyEmailsRelations: import("drizzle-orm").Relations<"party_emails", {
    party: import("drizzle-orm").One<"parties", true>;
}>;
export declare const partyPhonesRelations: import("drizzle-orm").Relations<"party_phones", {
    party: import("drizzle-orm").One<"parties", true>;
}>;
export declare const partyAddressesRelations: import("drizzle-orm").Relations<"party_addresses", {
    party: import("drizzle-orm").One<"parties", true>;
}>;
//# sourceMappingURL=relations.d.ts.map