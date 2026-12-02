/**
 * Sync relations: intentionally none.
 *
 * The sync tables reference domain rows by soft ids only (plain uuid,
 * no foreign keys to domain tables): a change_log row can describe an entity that was
 * later hard-deleted, a capture can reference a client uuid that has
 * no server row yet, and a tombstone must survive its row. Cross-tenant
 * safety comes from the composite org_id scoping in every query, not
 * from FKs — the same soft-reference rule the rest of the schema uses
 * for cross-module refs. The org_id column DOES have a real FK to
 * organizations (orgRef), like every other table; only the domain
 * entity_id / client_entity_id / server_entity_id columns are soft.
 */
export {}
