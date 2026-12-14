import { draftMode } from "next/headers"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const rawRedirect = searchParams.get("redirect") ?? "/en"
  const safeRedirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/en"

  const draft = await draftMode()
  draft.disable()

  return NextResponse.redirect(new URL(safeRedirect, request.url))
}
