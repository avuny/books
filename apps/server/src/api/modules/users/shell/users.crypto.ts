import bcrypt from "bcryptjs"
import { config } from "../../../config.js"

/**
 * Dummy hashes for the constant-time compare on an unknown identifier, one per bcrypt cost (#1641).
 *
 * The compare has to take the same time as a real one, so its cost has to be the cost the real
 * hashes use, which is `config.BCRYPT_ROUNDS`. It used to be a single cost-12 constant while the
 * default configuration is 10, so an unknown identifier cost four times a real compare: CPU spent
 * on the exact path a credential-stuffing run hammers, and a timing difference pointing the wrong
 * way (the missing-account answer was the slow one).
 *
 * They are constants rather than hashes generated at boot on purpose: generating one costs a whole
 * hash inside the first request of every isolate, which is the budget this is trying to protect.
 * The plaintext is a throwaway string; nothing ever compares equal to it.
 */
const DUMMY_HASHES: Record<number, string> = {
  10: "$2b$10$SFFZoCK9w3.w2W5gv2917ODwR6ig1qkh9gekIeqonK1kSJ9C4Pzzu",
  11: "$2b$11$qJRn69dlZXHo6/S.D9eAjeixJDMODoXtCIkrbeUP.qmosxvZnhQdS",
  12: "$2a$12$e8Y6Z2eK7pW5yM2hU0LdI.98G3F2K1J0H4G3F2K1J0H4G3F2K1J0H",
}

/**
 * The dummy hash whose cost matches the configured rounds. A configuration outside the table keeps
 * the cost-12 constant this module has always used, so a non-standard cost behaves exactly as it
 * did rather than quietly getting a cheaper compare.
 */
export function dummyHashFor(rounds: number = config.BCRYPT_ROUNDS): string {
  return DUMMY_HASHES[rounds] ?? DUMMY_HASHES[12]!
}

/**
 * Hash password with bcryptjs using configured rounds (D6).
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, config.BCRYPT_ROUNDS)
}

/**
 * Compare password against bcrypt hash (D6).
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

/**
 * Dummy password compare to maintain constant response timing when an identifier does not exist (D6).
 */
export async function verifyDummyPassword(password: string): Promise<boolean> {
  return bcrypt.compare(password, dummyHashFor())
}

/**
 * True when a stored bcrypt hash was made with more rounds than the current setting.
 * Such hashes still verify, but cost more CPU than a Worker request should spend (D7).
 */
export function needsRehash(hash: string, rounds: number = config.BCRYPT_ROUNDS): boolean {
  const m = /^\$2[abxy]\$(\d{2})\$/.exec(hash)
  return m ? Number(m[1]) > rounds : false
}
