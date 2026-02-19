import { NextRequest, NextResponse } from "next/server"
import { getLogs } from "@/lib/vault/logs"

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const filters = {
    date: searchParams.get("date") || undefined,
    action: searchParams.get("action") || undefined,
    server: searchParams.get("server") || undefined,
    result: searchParams.get("result") || undefined,
    search: searchParams.get("search") || undefined,
  }

  const logs = await getLogs(filters)
  return NextResponse.json(logs)
}
