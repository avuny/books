import type { SiteMediaMime } from "@avuny/contracts/platform-admin"

/**
 * Reads an image's pixel size from its own bytes, and decides what it is from those bytes rather
 * than from the type the browser claimed.
 *
 * Both halves matter for the media table: `width` and `height` are NOT NULL with a `> 0` check,
 * so a file whose size cannot be read has to be refused at the door rather than stored with a
 * guess. Nothing here decodes pixels; each format puts its dimensions in a header, and only the
 * header is parsed.
 */

export interface ImageSize {
  width: number
  height: number
}

const ascii = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end))

const be32 = (bytes: Uint8Array, at: number): number =>
  ((bytes[at]! << 24) |
    (bytes[at + 1]! << 16) |
    (bytes[at + 2]! << 8) |
    bytes[at + 3]!) >>>
  0

const be16 = (bytes: Uint8Array, at: number): number =>
  (bytes[at]! << 8) | bytes[at + 1]!

/** 89 50 4E 47 0D 0A 1A 0A, then IHDR: width and height are the first two uint32 fields. */
const pngSize = (bytes: Uint8Array): ImageSize | null => {
  if (bytes.length < 24) return null
  if (ascii(bytes, 12, 16) !== "IHDR") return null
  return { width: be32(bytes, 16), height: be32(bytes, 20) }
}

/**
 * JPEG walks the marker chain until a start-of-frame marker, whose payload carries height then
 * width. Standalone markers (SOI, EOI, restart) have no length field; every other marker does.
 */
const jpegSize = (bytes: Uint8Array): ImageSize | null => {
  let at = 2
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1
      continue
    }
    const marker = bytes[at + 1]!
    if (marker === 0xff) {
      at += 1
      continue
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      at += 2
      continue
    }
    const length = be16(bytes, at + 2)
    const isStartOfFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    if (isStartOfFrame) {
      if (at + 9 > bytes.length) return null
      return { height: be16(bytes, at + 5), width: be16(bytes, at + 7) }
    }
    if (length < 2) return null
    at += 2 + length
  }
  return null
}

/** RIFF container. VP8X carries canvas size, VP8 a frame header, VP8L packed 14-bit halves. */
const webpSize = (bytes: Uint8Array): ImageSize | null => {
  if (bytes.length < 16) return null
  const chunk = ascii(bytes, 12, 16)
  if (chunk === "VP8X") {
    if (bytes.length < 30) return null
    const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16))
    const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16))
    return { width, height }
  }
  if (chunk === "VP8 ") {
    if (bytes.length < 30) return null
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null
    const width = ((bytes[27]! & 0x3f) << 8) | bytes[26]!
    const height = ((bytes[29]! & 0x3f) << 8) | bytes[28]!
    return { width, height }
  }
  if (chunk === "VP8L") {
    if (bytes.length < 25) return null
    if (bytes[20] !== 0x2f) return null
    const bits =
      (bytes[21]! | (bytes[22]! << 8) | (bytes[23]! << 16) | (bytes[24]! << 24)) >>> 0
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  return null
}

/**
 * AVIF and HEIF are ISO-BMFF: the image's own size lives in an `ispe` box, whose payload is
 * version and flags, then width and height as uint32. The box is found by walking the top level
 * boxes rather than searching for the four letters, so a string inside the pixel data cannot
 * stand in for the header.
 */
const avifSize = (bytes: Uint8Array): ImageSize | null => {
  const walk = (start: number, end: number, depth: number): ImageSize | null => {
    let at = start
    while (at + 8 <= end && depth < 6) {
      const size = be32(bytes, at)
      const type = ascii(bytes, at + 4, at + 8)
      if (size < 8) return null
      const boxEnd = Math.min(at + size, end)
      if (type === "ispe") {
        if (at + 20 > boxEnd) return null
        return { width: be32(bytes, at + 12), height: be32(bytes, at + 16) }
      }
      if (type === "meta") {
        // `meta` is a full box: 4 bytes of version and flags before its children.
        const found = walk(at + 12, boxEnd, depth + 1)
        if (found) return found
      } else if (type === "iprp" || type === "ipco" || type === "moov") {
        const found = walk(at + 8, boxEnd, depth + 1)
        if (found) return found
      }
      at = boxEnd
    }
    return null
  }
  return walk(0, bytes.length, 0)
}

/** SVG states its size as attributes, and falls back to the viewBox when they are percentages. */
const svgSize = (bytes: Uint8Array): ImageSize | null => {
  const text = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 4096)))
  const svgTag = /<svg\b[^>]*>/i.exec(text)?.[0]
  if (!svgTag) return null
  const attribute = (name: string) =>
    new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i").exec(svgTag)?.[1]
  const length = (value: string | undefined): number | null => {
    if (!value) return null
    const match = /^([0-9]*\.?[0-9]+)\s*(px)?$/i.exec(value.trim())
    return match ? Math.round(Number(match[1])) : null
  }
  const width = length(attribute("width"))
  const height = length(attribute("height"))
  if (width && height) return { width, height }
  const viewBox = attribute("viewBox")
  if (!viewBox) return null
  const parts = viewBox.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4) return null
  const [, , boxWidth, boxHeight] = parts
  if (!boxWidth || !boxHeight) return null
  return { width: Math.round(boxWidth), height: Math.round(boxHeight) }
}

/** What the bytes actually are, ignoring what the upload said they were. */
export const sniffImageMime = (bytes: Uint8Array): SiteMediaMime | null => {
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG")
    return "image/png"
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg"
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP")
    return "image/webp"
  if (bytes.length >= 12 && ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12)
    if (brand === "avif" || brand === "avis") return "image/avif"
  }
  const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 512)))
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg\b/i.test(head))
    return "image/svg+xml"
  return null
}

/** Pixel size from the header, or null when this format's header is not readable. */
export const readImageSize = (
  bytes: Uint8Array,
  mime: SiteMediaMime
): ImageSize | null => {
  const size =
    mime === "image/png"
      ? pngSize(bytes)
      : mime === "image/jpeg"
        ? jpegSize(bytes)
        : mime === "image/webp"
          ? webpSize(bytes)
          : mime === "image/avif"
            ? avifSize(bytes)
            : svgSize(bytes)
  if (!size) return null
  if (size.width <= 0 || size.height <= 0) return null
  return size
}
