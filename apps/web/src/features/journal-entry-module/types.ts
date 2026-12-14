import type {
  JournalEntryDto,
  JournalEntryLineDto,
  JournalEntryListItemDto,
  JournalEntryStatus,
} from "@avuny/contracts"

export type {
  JournalEntryDto,
  JournalEntryLineDto,
  JournalEntryListItemDto,
  JournalEntryStatus,
}

// UI-only types: the status tabs of the read-only journals list (#1151).
export type JournalEntryScope = "all" | JournalEntryStatus
