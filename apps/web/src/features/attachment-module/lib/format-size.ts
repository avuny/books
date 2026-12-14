/** "1.5 MB" style size for a file. Binary units (1 MB = 1024 KB), one decimal at most. */
export function formatFileSize(bytes: number, locale = "en"): string {
  const units = ["B", "KB", "MB", "GB"]
  let value = Math.max(0, bytes)
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  const text = new Intl.NumberFormat(locale, {
    maximumFractionDigits: i === 0 ? 0 : 1,
  }).format(value)
  return `${text} ${units[i]}`
}
