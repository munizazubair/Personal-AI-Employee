import { NextRequest, NextResponse } from "next/server"
import path from "path"
import fs from "fs/promises"
import fg from "fast-glob"
import { getProjectRoot } from "@/lib/utils"

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { ids, action } = body as { ids: string[]; action: "approve" | "reject" }

  if (!ids || !Array.isArray(ids) || !action) {
    return NextResponse.json({ error: "ids and action required" }, { status: 400 })
  }

  const root = getProjectRoot()
  let count = 0

  // Find and update the matching files across all platform outgoing dirs
  const platforms = ["facebook", "instagram", "linkedin", "twitter", "whatsapp"]

  for (const platform of platforms) {
    const dir = path.join(root, "watchers", "outgoing", platform)
    const pattern = path.join(dir, "*.json").replace(/\\/g, "/")
    const files = await fg(pattern)

    for (const filePath of files) {
      const fileId = path.basename(filePath, ".json")
      if (!ids.includes(fileId)) continue

      try {
        const raw = await fs.readFile(filePath, "utf-8")
        const data = JSON.parse(raw)

        if (action === "approve") {
          data.status = "approved"
          data.approved_at = new Date().toISOString()
          await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8")
        } else {
          data.status = "rejected"
          data.rejected_at = new Date().toISOString()
          await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8")
        }
        count++
      } catch {
        // Skip files that can't be processed
      }
    }
  }

  return NextResponse.json({ status: action, count })
}
