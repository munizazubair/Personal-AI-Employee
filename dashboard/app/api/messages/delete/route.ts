import { NextRequest, NextResponse } from "next/server"
import path from "path"
import fs from "fs/promises"
import fg from "fast-glob"
import { getProjectRoot } from "@/lib/utils"

/**
 * DELETE /api/messages/delete
 *
 * Body options:
 * - { ids: string[] }           — delete specific messages by ID
 * - { platform: string }        — delete all answered messages for a platform
 *
 * Only deletes messages that have been "answered" — meaning a corresponding
 * REPLY_* file exists in the outgoing directory with status "sent".
 * Messages without answers are preserved.
 */
export async function POST(req: NextRequest) {
  const body = await req.json()
  const root = getProjectRoot()
  const deleted: string[] = []
  const skipped: string[] = []

  if (body.ids && Array.isArray(body.ids)) {
    // Delete specific messages by ID (only if answered)
    for (const id of body.ids) {
      const platform = detectPlatform(id)
      if (!platform) { skipped.push(id); continue }

      const filePath = path.join(root, "watchers", "incoming", platform, `${id}.json`)
      try {
        await fs.access(filePath)

        // Check if this message has been answered
        const isAnswered = await hasBeenAnswered(root, platform, id)
        if (isAnswered) {
          await fs.unlink(filePath)
          deleted.push(id)
        } else {
          skipped.push(id)
        }
      } catch {
        skipped.push(id)
      }
    }
  } else if (body.platform) {
    // Delete all answered messages for a platform
    const platform = body.platform
    const dir = path.join(root, "watchers", "incoming", platform)
    const pattern = path.join(dir, "*.json").replace(/\\/g, "/")

    try {
      const files = await fg(pattern)
      for (const filePath of files) {
        const id = path.basename(filePath, ".json")
        if (id === "processed_ids") continue

        const isAnswered = await hasBeenAnswered(root, platform, id)
        if (isAnswered) {
          await fs.unlink(filePath)
          deleted.push(id)
        } else {
          skipped.push(id)
        }
      }
    } catch {
      // Directory doesn't exist
    }
  }

  return NextResponse.json({
    deleted: deleted.length,
    skipped: skipped.length,
    deletedIds: deleted,
    skippedIds: skipped,
  })
}

function detectPlatform(id: string): string | null {
  if (id.includes("WA_") || id.startsWith("msg_WA")) return "whatsapp"
  if (id.includes("FB_") || id.startsWith("msg_FB")) return "facebook"
  if (id.includes("IG_") || id.startsWith("msg_IG")) return "instagram"
  if (id.includes("TW_") || id.startsWith("msg_TW")) return "twitter"
  if (id.includes("LI_") || id.startsWith("msg_LI")) return "linkedin"
  return null
}

/**
 * Check if a message has been answered by looking for REPLY_* files
 * in the outgoing directory with status "sent".
 */
async function hasBeenAnswered(root: string, platform: string, msgId: string): Promise<boolean> {
  const outDir = path.join(root, "watchers", "outgoing", platform)
  const pattern = path.join(outDir, "REPLY_*.json").replace(/\\/g, "/")

  try {
    const replyFiles = await fg(pattern)
    // If there are any sent replies for this platform, consider answered
    for (const replyPath of replyFiles) {
      try {
        const raw = await fs.readFile(replyPath, "utf-8")
        const data = JSON.parse(raw)
        if (data.status === "sent") {
          return true
        }
      } catch {
        continue
      }
    }
  } catch {
    // No outgoing directory
  }

  return false
}
