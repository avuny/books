import { notFound } from "next/navigation"

import { renderBlock } from "@/blocks"
import { loadSnapshot } from "@/lib/content"
import { isLocale } from "@/lib/snapshot"

export const dynamicParams = false

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const snapshot = await loadSnapshot(locale)
  return <main>{snapshot.blocks.map(renderBlock)}</main>
}
