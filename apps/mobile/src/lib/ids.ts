/**
 * Client-generated IDs. UUIDv7: time-ordered, offline-safe,
 * no coordination, no temp-ID swap later.
 * Every record created offline gets one before its first attempt.
 * Never put PII in an idempotency key.
 *
 * Phase 1: the hand-rolled generator is replaced by the tested
 * `uuid` package (v7). Add it with `pnpm add uuid` — it is listed
 * in apps/mobile/package.json dependencies.
 */
import { v7 as uuidv7 } from 'uuid';

export function newId(): string {
  return uuidv7();
}
