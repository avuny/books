import { describe, expect, it } from "vitest"

import { formatFileSize } from "./format-size"

describe("formatFileSize", () => {
  it("formats bytes, KB, MB and GB", () => {
    expect(formatFileSize(0)).toBe("0 B")
    expect(formatFileSize(512)).toBe("512 B")
    expect(formatFileSize(1536)).toBe("1.5 KB")
    expect(formatFileSize(10 * 1024 * 1024)).toBe("10 MB")
    expect(formatFileSize(5 * 1024 ** 3)).toBe("5 GB")
  })
})
