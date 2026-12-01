import { useState } from 'react';

export interface Session {
  userId: string;
  orgId: string;
  accessToken: string;
}

/**
 * Session. Tokens live in expo-secure-store (iOS Keychain /
 * Android Keystore), never in SQLite, never in the bundle.
 * A refresh token may expire while the phone is offline for weeks:
 * keep the outbox, prompt re-auth, resume. Never clear local
 * data on a 401. Warn before sign-out deletes a DB with pending writes.
 * Scaffold only: this hook returns no session until wired.
 */
export function useSession(): { session: Session | null } {
  const [session] = useState<Session | null>(null);
  return { session };
}
