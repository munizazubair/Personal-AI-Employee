import { NextRequest, NextResponse } from "next/server"
import { getBriefings, getBriefing } from "@/lib/vault/briefings"

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")

  if (id) {
    const briefing = await getBriefing(id)
    if (!briefing) {
      return NextResponse.json({ error: "Briefing not found" }, { status: 404 })
    }
    return NextResponse.json(briefing)
  }

  const briefings = await getBriefings()
  return NextResponse.json(briefings)
}
