/**
 * Self-service permission keys live in contracts (#1401) so the owning
 * leave/attendance/expenses services can check `request_change:hr-self`
 * on the actor's own row without a cross-module import edge into this
 * module (module-deps.test.ts, S1-02). Re-exported here so this
 * module's own imports keep their local surface; the key definitions
 * and their rationale are documented at the contracts definition.
 */
export { SELF_SERVICE_PERMISSIONS } from "@avuny/contracts"
