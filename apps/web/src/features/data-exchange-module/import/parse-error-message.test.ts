import { describe, expect, it } from "vitest"

import { ParseError } from "../parser/limits.js"
import { nextStepAfterParse, parseErrorMessageKey } from "./parse-error-message"

describe("parseErrorMessageKey (#1619)", () => {
  it("names what to remove when a macro, link or embedded object was refused", () => {
    expect(
      parseErrorMessageKey(
        new ParseError("UNSAFE_FILE", { reason: "blocked-part" })
      )
    ).toBe("import.parseErrors.UNSAFE_FILE_REASONS.parts")
  })

  it("names the size problem for every way a package can be too large once unpacked", () => {
    for (const reason of ["ratio", "entries", "uncompressed-size", "zip64"]) {
      expect(
        parseErrorMessageKey(new ParseError("UNSAFE_FILE", { reason }))
      ).toBe("import.parseErrors.UNSAFE_FILE_REASONS.size")
    }
  })

  it("names a malformed archive rather than listing every refusal", () => {
    expect(
      parseErrorMessageKey(new ParseError("UNSAFE_FILE", { reason: "path" }))
    ).toBe("import.parseErrors.UNSAFE_FILE_REASONS.structure")
  })

  it("falls back to the code's own copy when the reason is unknown or absent", () => {
    // A newer guard could add a reason this build has no sentence for; the generic safety copy is
    // still true, so the message degrades to it instead of showing a raw key.
    expect(
      parseErrorMessageKey(
        new ParseError("UNSAFE_FILE", { reason: "brand-new" })
      )
    ).toBe("import.parseErrors.UNSAFE_FILE")
    expect(parseErrorMessageKey(new ParseError("UNSAFE_FILE"))).toBe(
      "import.parseErrors.UNSAFE_FILE"
    )
  })

  it("keeps every other parse failure on its own code", () => {
    expect(parseErrorMessageKey(new ParseError("TOO_MANY_ROWS"))).toBe(
      "import.parseErrors.TOO_MANY_ROWS"
    )
    expect(parseErrorMessageKey(new ParseError("UNREADABLE"))).toBe(
      "import.parseErrors.UNREADABLE"
    )
  })

  it("returns null for anything that is not a parse failure, so the caller uses the API message", () => {
    expect(parseErrorMessageKey(new Error("boom"))).toBeNull()
    expect(parseErrorMessageKey(null)).toBeNull()
  })
})

describe("nextStepAfterParse (#1619)", () => {
  it("opens the format step only when a table was actually parsed", () => {
    expect(nextStepAfterParse({ headers: ["a"], rows: [] })).toBe("format")
    // The bug: a refused workbook left the wizard on the format step with no table and the failed
    // file's settings, so the next file was parsed as a workbook.
    expect(nextStepAfterParse(null)).toBe("upload")
  })
})
