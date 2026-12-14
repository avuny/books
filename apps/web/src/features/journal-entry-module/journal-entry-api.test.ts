import { describe, expect, it, vi } from "vitest"

vi.mock("@/api", () => ({
  useGetJournalEntry: vi.fn(),
  useListJournalEntries: vi.fn(),
}))

import {
  normalizeJournalEntry,
  normalizeJournalEntryListItem,
} from "./journal-entry-api"

const listItem = {
  id: "11111111-1111-4111-8111-111111111111",
  orgId: "22222222-2222-4222-8222-222222222222",
  entryNumber: "JE-000001",
  date: "2026-12-10",
  status: "POSTED",
  currency: "USD",
  totalDebit: "42000",
  totalCredit: "42000",
  createdAt: "2026-12-10T10:00:00.000Z",
  updatedAt: "2026-12-10T10:00:00.000Z",
}

describe("journal-entry-api normalization", () => {
  it("turns missing nullable fields into null on a list item", () => {
    const item = normalizeJournalEntryListItem(listItem)
    expect(item.description).toBeNull()
    expect(item.sourceType).toBeNull()
    expect(item.sourceId).toBeNull()
    expect(item.sourceRef).toBeNull()
    expect(item.reversalOfId).toBeNull()
    expect(item.reversedById).toBeNull()
    expect(item.createdBy).toBeNull()
    expect(item.postedAt).toBeNull()
    expect(item.postedBy).toBeNull()
    expect(item.status).toBe("POSTED")
    expect(item.totalDebit).toBe("42000")
  })

  it("keeps the account code and name beside the id on detail lines", () => {
    const entry = normalizeJournalEntry({
      ...listItem,
      lines: [
        {
          id: "33333333-3333-4333-8333-333333333333",
          lineNo: 1,
          accountId: "44444444-4444-4444-8444-444444444444",
          accountCode: "1010",
          accountName: "Cash on Hand",
          debit: "42000",
          credit: "0",
        },
      ],
    })
    expect(entry.lines).toHaveLength(1)
    expect(entry.lines[0]?.accountCode).toBe("1010")
    expect(entry.lines[0]?.accountName).toBe("Cash on Hand")
    expect(entry.lines[0]?.description).toBeNull()
  })

  it("defaults a missing lines array to empty", () => {
    expect(normalizeJournalEntry(listItem).lines).toEqual([])
  })
})
