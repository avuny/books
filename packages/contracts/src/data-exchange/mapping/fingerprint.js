/** Header text as compared by matching and fingerprints: trim, lower, strip BOM, collapse spaces, `_ - .` as space. */
export function normalizeHeader(h) {
    return h
        .replace(/^\uFEFF/, "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[_\-.]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
/** Same latin text without diacritics. Arabic is left alone. */
export function foldLatin(s) {
    return s.normalize("NFD").replace(/([a-z])[\u0300-\u036f]+/g, "$1").normalize("NFC");
}
/** Sorted normalized headers joined; stable regardless of column order. FNV-1a 64-bit as hex (not a security hash). */
export function headerFingerprint(headers) {
    const key = [...new Set(headers.map(normalizeHeader).filter((h) => h !== ""))].sort().join("\u001f");
    let h = 0xcbf29ce484222325n;
    for (let i = 0; i < key.length; i++) {
        h ^= BigInt(key.charCodeAt(i));
        h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
    }
    return h.toString(16).padStart(16, "0");
}
/** How many headers differ between two files (symmetric difference). Used to offer a saved template (within 2). */
export function headerDistance(a, b) {
    const sa = new Set(a.map(normalizeHeader).filter(Boolean));
    const sb = new Set(b.map(normalizeHeader).filter(Boolean));
    let d = 0;
    for (const x of sa)
        if (!sb.has(x))
            d++;
    for (const x of sb)
        if (!sa.has(x))
            d++;
    return d;
}
