/**
 * `@avuny/sync` — reusable offline-sync engine for Avuny apps.
 *
 * Pure sync logic: outbox, checkpoint pull, mutation drain,
 * capture promotion, conflicts, attachments, engine registry.
 * No app imports, no Expo / React Native imports, no PowerSync
 * SDK — the host app injects its platform pieces once via
 * `configureSync` (see host.ts). The app's thin adapter layer
 * re-exports these names from `apps/mobile/src/lib/sync/*` so
 * existing imports keep working.
 *
 * Deliberately NOT here: startup wiring (the app calls
 * `initSyncEngines` / `drainOutbox` / `promotePendingCaptures`
 * from its own startup), quota, permission/costing code, and
 * any view code (`features/sync/` stays in the app).
 */
export * from './types.js';
export * from './pos.js';
export * from './schema.js';
export * from './api.js';
export * from './host.js';
export * from './outbox.js';
export * from './checkpoint.js';
export * from './mutations.js';
export * from './promotion.js';
export * from './conflicts.js';
export * from './attachments.js';
export * from './engine.js';
export * from './signout.js';
