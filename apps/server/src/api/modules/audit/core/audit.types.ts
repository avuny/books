import type { AuditEventType } from "@avuny/contracts"

/**
 * Payload for writing a single audit event.
 * All fields are optional except eventType and outcome; pass only what you have.
 * Never include passwords, OTP codes, tokens or raw identifiers of unknown users (D13).
 */
export interface WriteAuditEventInput {
  eventType: AuditEventType
  outcome: "success" | "failure"
  actorUserId?: string
  subjectUserId?: string
  sessionId?: string
  /** Hex HMAC-SHA256(AUDIT_HMAC_SECRET, normalized identifier). Required for throttle events. */
  identifierHmac?: string
  ipAddress?: string
  userAgent?: string
  requestId?: string
  /**
   * The sign-in request writing this row (#2223). Set only by the sign-in path, and only when the
   * caller can also retry the write safely: the audit row's unique index on this value is what
   * makes a second attempt land where the first one landed. Left undefined everywhere else.
   */
  signInRequestId?: string
  /** Masked display info and extra context. Never raw identifiers of unknown users. */
  metadata?: Record<string, unknown>
}
