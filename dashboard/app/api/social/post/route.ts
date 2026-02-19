import { NextRequest, NextResponse } from "next/server"
import path from "path"
import fs from "fs/promises"
import { getProjectRoot } from "@/lib/utils"
import type { Platform } from "@/types/message"

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { platform, content, type = "POST" } = body as {
    platform: Platform
    content: string
    type?: "POST" | "REPLY"
    to?: string
  }

  if (!platform || !content) {
    return NextResponse.json({ error: "platform and content required" }, { status: 400 })
  }

  const root = getProjectRoot()
  const outDir = path.join(root, "watchers", "outgoing", platform)
  await fs.mkdir(outDir, { recursive: true })

  const timestamp = new Date().toISOString()
  const slug = timestamp.replace(/[:.]/g, "-")
  const filename = `${type}_${slug}.json`
  const filePath = path.join(outDir, filename)

  const data = {
    content,
    platform,
    type,
    status: "queued",
    timestamp,
    ...(body.to ? { to: body.to } : {}),
  }

  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8")

  return NextResponse.json({ status: "queued", filename, path: filePath })
}
