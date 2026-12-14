/** Narrow views of the code-owned catalog served by the editor catalog endpoint. */
export type CatalogModule = {
  key: string
  label: { en: string; ar: string }
  route: string
  status: string
}
export type CatalogWidget = {
  key: string
  label: { en: string; ar: string }
  sizes: string[]
  status: string
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null

const label = (v: unknown): { en: string; ar: string } | null =>
  isRecord(v) && typeof v.en === "string" && typeof v.ar === "string"
    ? { en: v.en, ar: v.ar }
    : null

export function toCatalogModules(raw: readonly unknown[]): CatalogModule[] {
  return raw.flatMap((r) => {
    if (!isRecord(r) || typeof r.key !== "string") return []
    const l = label(r.label)
    if (!l) return []
    return [
      {
        key: r.key,
        label: l,
        route: typeof r.route === "string" ? r.route : "",
        status: typeof r.status === "string" ? r.status : "",
      },
    ]
  })
}

export function toCatalogWidgets(raw: readonly unknown[]): CatalogWidget[] {
  return raw.flatMap((r) => {
    if (!isRecord(r) || typeof r.key !== "string") return []
    const l = label(r.label)
    if (!l || !Array.isArray(r.sizes)) return []
    return [
      {
        key: r.key,
        label: l,
        sizes: r.sizes.filter((s): s is string => typeof s === "string"),
        status: typeof r.status === "string" ? r.status : "",
      },
    ]
  })
}

/** Retired catalog entries stay visible on old versions but cannot be newly picked. */
export const selectable = <T extends { status: string }>(items: T[]): T[] =>
  items.filter((i) => i.status !== "retired")
