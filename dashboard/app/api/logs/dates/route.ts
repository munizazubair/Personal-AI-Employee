import { NextResponse } from "next/server"
import { getLogDates } from "@/lib/vault/logs"

export async function GET() {
  const dates = await getLogDates()
  return NextResponse.json(dates)
}
