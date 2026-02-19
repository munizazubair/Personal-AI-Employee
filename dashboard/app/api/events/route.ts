import { NextRequest, NextResponse } from "next/server"
import { getEvents } from "@/lib/vault/events"

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const filters = {
    category: searchParams.get("category") || undefined,
    status: searchParams.get("status") || undefined,
    priority: searchParams.get("priority") || undefined,
    source: searchParams.get("source") || undefined,
    folder: searchParams.get("folder") || undefined,
    limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : 50,
    offset: searchParams.get("offset") ? Number(searchParams.get("offset")) : 0,
  }

  const events = await getEvents(filters)
  return NextResponse.json(events)
}
