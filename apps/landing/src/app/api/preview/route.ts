import { draftMode } from "next/headers"
import { NextResponse } from "next/server"

import { isLocale } from "@/lib/snapshot"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const secret = searchParams.get("secret")
  const expectedSecret = process.env.PREVIEW_SECRET

  if (!expectedSecret || secret !== expectedSecret) {
    return NextResponse.json({ error: "Invalid preview secret" }, { status: 401 })
  }

  const localeParam = searchParams.get("locale") ?? "en"
  const locale = isLocale(localeParam) ? localeParam : "en"
  const rawSlug = searchParams.get("slug") ?? ""
  const cleanSlug = rawSlug.replace(/^\/+/, "").replace(/[^a-zA-Z0-9\-_/]/g, "")
  const target = cleanSlug ? `/${locale}/${cleanSlug}` : `/${locale}`

  const draft = await draftMode()
  draft.enable()

  return NextResponse.redirect(new URL(target, request.url))
}
