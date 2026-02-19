import { NextRequest, NextResponse } from "next/server"
import { getOutgoingMessages } from "@/lib/vault/messages"
import type { Platform } from "@/types/message"

export async function GET(req: NextRequest) {
  const platform = req.nextUrl.searchParams.get("platform") as Platform | null
  const messages = await getOutgoingMessages(platform || undefined)
  return NextResponse.json(messages)
}
