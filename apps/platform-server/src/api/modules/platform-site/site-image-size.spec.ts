import { describe, expect, it } from "vitest"
import { readImageSize, sniffImageMime } from "./site-image-size.js"
import { sanitizeSvg } from "./site-svg-sanitize.js"

/**
 * The image header readers and the SVG sanitizer, against bytes built here rather than fixtures on
 * disk: a header is a few dozen bytes, and a hand-built one can be wrong in exactly the way the
 * reader has to catch.
 */

const bytes = (...parts: (number[] | Uint8Array | string)[]): Uint8Array => {
  const flat: number[] = []
  for (const part of parts) {
    if (typeof part === "string") flat.push(...new TextEncoder().encode(part))
    else flat.push(...part)
  }
  return new Uint8Array(flat)
}

const be32 = (value: number): number[] => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
]

const png = (width: number, height: number): Uint8Array =>
  bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    be32(13),
    "IHDR",
    be32(width),
    be32(height),
    [8, 6, 0, 0, 0]
  )

const jpeg = (width: number, height: number): Uint8Array =>
  bytes(
    [0xff, 0xd8],
    // An APP0 segment first, so the reader has to walk past a marker it does not care about.
    [0xff, 0xe0, 0x00, 0x10],
    "JFIF\0",
    [1, 1, 0, 0, 1, 0, 1, 0, 0],
    [0xff, 0xc0, 0x00, 0x11, 0x08],
    [(height >> 8) & 0xff, height & 0xff],
    [(width >> 8) & 0xff, width & 0xff],
    [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]
  )

const webpVp8x = (width: number, height: number): Uint8Array =>
  bytes(
    "RIFF",
    [0x00, 0x00, 0x00, 0x00],
    "WEBP",
    "VP8X",
    [10, 0, 0, 0],
    [0, 0, 0, 0],
    [(width - 1) & 0xff, ((width - 1) >> 8) & 0xff, ((width - 1) >> 16) & 0xff],
    [(height - 1) & 0xff, ((height - 1) >> 8) & 0xff, ((height - 1) >> 16) & 0xff]
  )

const webpVp8l = (width: number, height: number): Uint8Array => {
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14)
  return bytes(
    "RIFF",
    [0x00, 0x00, 0x00, 0x00],
    "WEBP",
    "VP8L",
    [5, 0, 0, 0],
    [0x2f],
    [bits & 0xff, (bits >>> 8) & 0xff, (bits >>> 16) & 0xff, (bits >>> 24) & 0xff]
  )
}

const avif = (width: number, height: number): Uint8Array => {
  const ispePayload = bytes([0, 0, 0, 0], be32(width), be32(height))
  const ispeBox = bytes(be32(8 + ispePayload.length), "ispe", ispePayload)
  const metaPayload = bytes([0, 0, 0, 0], ispeBox)
  const metaBox = bytes(be32(8 + metaPayload.length), "meta", metaPayload)
  const ftypPayload = bytes("avif", [0, 0, 0, 0], "avif", "mif1")
  const ftypBox = bytes(be32(8 + ftypPayload.length), "ftyp", ftypPayload)
  return bytes(ftypBox, metaBox)
}

describe("sniffImageMime", () => {
  it("names each accepted type from its own bytes", () => {
    expect(sniffImageMime(png(2, 3))).toBe("image/png")
    expect(sniffImageMime(jpeg(2, 3))).toBe("image/jpeg")
    expect(sniffImageMime(webpVp8x(2, 3))).toBe("image/webp")
    expect(sniffImageMime(avif(2, 3))).toBe("image/avif")
    expect(sniffImageMime(bytes('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe(
      "image/svg+xml"
    )
  })

  it("refuses a file whose bytes are not an image, whatever it is called", () => {
    expect(sniffImageMime(bytes("GIF89a", [1, 2, 3]))).toBeNull()
    expect(sniffImageMime(bytes("%PDF-1.7"))).toBeNull()
    expect(sniffImageMime(new Uint8Array(0))).toBeNull()
  })

  it("finds an svg behind an xml declaration and a licence comment", () => {
    expect(
      sniffImageMime(
        bytes('<?xml version="1.0"?>\n<!-- made by hand -->\n<svg width="10" height="10"/>')
      )
    ).toBe("image/svg+xml")
  })
})

describe("readImageSize", () => {
  it("reads png dimensions from IHDR", () => {
    expect(readImageSize(png(1200, 630), "image/png")).toEqual({
      width: 1200,
      height: 630,
    })
  })

  it("walks jpeg markers to the start of frame", () => {
    expect(readImageSize(jpeg(800, 600), "image/jpeg")).toEqual({
      width: 800,
      height: 600,
    })
  })

  it("reads both webp layouts", () => {
    expect(readImageSize(webpVp8x(1024, 512), "image/webp")).toEqual({
      width: 1024,
      height: 512,
    })
    expect(readImageSize(webpVp8l(300, 200), "image/webp")).toEqual({
      width: 300,
      height: 200,
    })
  })

  it("reads avif dimensions from the ispe box", () => {
    expect(readImageSize(avif(1920, 1080), "image/avif")).toEqual({
      width: 1920,
      height: 1080,
    })
  })

  it("uses svg attributes, then the viewBox when they are percentages", () => {
    expect(
      readImageSize(
        bytes('<svg xmlns="http://www.w3.org/2000/svg" width="64px" height="32px"/>'),
        "image/svg+xml"
      )
    ).toEqual({ width: 64, height: 32 })
    expect(
      readImageSize(
        bytes('<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 240 120"/>'),
        "image/svg+xml"
      )
    ).toEqual({ width: 240, height: 120 })
  })

  it("returns null rather than a guess when the header is not readable", () => {
    expect(readImageSize(bytes([0x89, 0x50, 0x4e, 0x47]), "image/png")).toBeNull()
    expect(readImageSize(bytes("<svg xmlns='http://www.w3.org/2000/svg'/>"), "image/svg+xml")).toBeNull()
    expect(readImageSize(png(0, 0), "image/png")).toBeNull()
  })
})

describe("sanitizeSvg", () => {
  const svg = (inner: string, attributes = 'width="10" height="10"') =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${inner}</svg>`

  it("keeps an ordinary drawing intact", () => {
    const clean = svg('<rect width="10" height="10" fill="#000"/>')
    expect(sanitizeSvg(clean)).toBe(clean)
  })

  it("removes a script element and an inline handler", () => {
    const dirty = svg('<script>alert(1)</script><rect onclick="alert(2)" width="10" height="10"/>')
    const out = sanitizeSvg(dirty)
    expect(out).not.toBeNull()
    expect(out!.toLowerCase()).not.toContain("<script")
    expect(out!).not.toContain("onclick")
    expect(out!).toContain("<rect")
  })

  it("removes an external reference but keeps a fragment reference", () => {
    const dirty = svg('<use href="https://example.test/evil.svg#x"/><use href="#local"/>')
    const out = sanitizeSvg(dirty)!
    expect(out).not.toContain("example.test")
    expect(out).toContain("#local")
  })

  it("refuses a document that is not an svg, and one that cannot be made safe", () => {
    expect(sanitizeSvg("<html><body>no</body></html>")).toBeNull()
    expect(sanitizeSvg('<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]>' + svg(""))).toBeNull()
  })
})
