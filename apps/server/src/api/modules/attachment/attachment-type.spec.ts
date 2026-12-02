import { describe, expect, it } from "vitest"
import {
  detectAttachmentType,
  safeAttachmentFileName,
} from "./attachment-type.js"

const b = (s: string) => new TextEncoder().encode(s)
const zip = (...names: string[]) =>
  Uint8Array.from([0x50, 0x4b, 0x03, 0x04, ...b(names.join(" "))])

describe("detectAttachmentType", () => {
  it("reads the type from the bytes, not the name", () => {
    expect(detectAttachmentType(b("%PDF-1.7 x"), "evil.exe")?.contentType).toBe(
      "application/pdf"
    )
    expect(
      detectAttachmentType(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]),
        "a.pdf"
      )?.contentType
    ).toBe("image/png")
    expect(
      detectAttachmentType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]), "a.png")
        ?.extension
    ).toBe("jpg")
    expect(detectAttachmentType(b("GIF89a.."), "a")?.contentType).toBe(
      "image/gif"
    )
    expect(detectAttachmentType(b("RIFF....WEBPVP8 "), "a")?.contentType).toBe(
      "image/webp"
    )
  })

  it("accepts Office Open XML, refuses macros and plain zips", () => {
    expect(
      detectAttachmentType(
        zip("[Content_Types].xml", "word/document.xml"),
        "a.docx"
      )?.extension
    ).toBe("docx")
    expect(
      detectAttachmentType(
        zip("[Content_Types].xml", "xl/workbook.xml"),
        "a.xlsx"
      )?.extension
    ).toBe("xlsx")
    expect(
      detectAttachmentType(zip("[Content_Types].xml", "ppt/slides"), "a.pptx")
        ?.extension
    ).toBe("pptx")
    expect(
      detectAttachmentType(
        zip("[Content_Types].xml", "word/", "vbaProject.bin"),
        "a.docm"
      )
    ).toBeNull()
    expect(detectAttachmentType(zip("readme.txt"), "a.zip")).toBeNull()
  })

  it("refuses SVG, HTML, scripts, executables and old Office files", () => {
    expect(detectAttachmentType(b("<svg xmlns='x'></svg>"), "a.svg")).toBeNull()
    expect(detectAttachmentType(b("<svg xmlns='x'></svg>"), "a.txt")).toBeNull()
    expect(detectAttachmentType(b("<html></html>"), "a.csv")).toBeNull()
    expect(detectAttachmentType(b("#!/bin/sh\nrm"), "a.txt")).toBeNull()
    expect(
      detectAttachmentType(Uint8Array.from([0x4d, 0x5a, 0x90, 0]), "a.txt")
    ).toBeNull()
    expect(
      detectAttachmentType(
        Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        "a.doc"
      )
    ).toBeNull()
  })

  it("accepts text and csv by extension once the bytes are text", () => {
    expect(detectAttachmentType(b("a,b\n1,2\n"), "x.csv")?.contentType).toBe(
      "text/csv"
    )
    expect(detectAttachmentType(b("hello"), "x.txt")?.contentType).toBe(
      "text/plain"
    )
    expect(detectAttachmentType(b("hello"), "x.bin")).toBeNull()
    expect(
      detectAttachmentType(Uint8Array.from([104, 0, 105]), "x.txt")
    ).toBeNull()
    expect(detectAttachmentType(new Uint8Array(0), "x.txt")).toBeNull()
  })
})

describe("safeAttachmentFileName", () => {
  it("strips paths and control characters and follows the detected extension", () => {
    expect(safeAttachmentFileName("../../etc/pass\u0000wd.exe", "pdf")).toBe(
      "passwd.pdf"
    )
    expect(safeAttachmentFileName("C:\\x\\scan.png", "png")).toBe("scan.png")
    expect(safeAttachmentFileName("   ", "txt")).toBe("file.txt")
    expect(safeAttachmentFileName("a".repeat(500), "pdf", 20).length).toBe(20)
  })
})
