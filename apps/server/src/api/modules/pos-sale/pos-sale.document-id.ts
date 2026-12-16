import { createHash } from "node:crypto"
import type { PosSaleStep } from "@avuny/contracts"

/**
 * The document id a quick sale's step is allowed to create (#1549 review).
 *
 * It is derived from the sale id and the step and from nothing else, so every attempt at that step computes
 * the same id with no stored state to lose. That is what makes the guarantee real: the document's own primary
 * key refuses a second document, whether or not any record of the first attempt survived. An earlier draft of
 * this kept the id in a ledger row and generated it at random, which only moved the window - losing the row
 * lost the id, and the retry would have computed a fresh one.
 *
 * A name-based UUID (version 5, SHA-1) in a namespace fixed for this purpose. Two sales cannot collide, the
 * four steps of one sale cannot collide, and the value is a valid uuid for the uuid columns it lands in.
 */
const POS_SALE_DOCUMENT_NAMESPACE = "6f1b0e2c-8d7a-5f3e-9c41-2b7d5a9e0c68"

const namespaceBytes = (): Buffer => {
  const hex = POS_SALE_DOCUMENT_NAMESPACE.replace(/-/g, "")
  return Buffer.from(hex, "hex")
}

const formatUuid = (bytes: Buffer): string => {
  const hex = bytes.subarray(0, 16).toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
}

export function posSaleDocumentId(saleId: string, step: PosSaleStep): string {
  const digest = createHash("sha1")
    .update(namespaceBytes())
    .update(`${saleId}:${step}`)
    .digest()
  // RFC 4122 version 5, variant 10xx.
  digest[6] = ((digest[6] ?? 0) & 0x0f) | 0x50
  digest[8] = ((digest[8] ?? 0) & 0x3f) | 0x80
  return formatUuid(digest)
}
