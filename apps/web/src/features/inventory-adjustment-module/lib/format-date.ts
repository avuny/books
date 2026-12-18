/**
 * Re-export of the shared date formatters (#1256): one helper for the whole web
 * app, no divergent per-module copies. Call sites pass `i18n.language` (#1262).
 */
export { formatDateOnly, formatDateTime } from "@/lib/format-date"
