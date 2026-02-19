import path from "path"
import fs from "fs/promises"
import fg from "fast-glob"
import { getProjectRoot } from "@/lib/utils"
import type { Platform, IncomingMessage, OutgoingMessage } from "@/types/message"

const PLATFORMS: Platform[] = ["facebook", "instagram", "linkedin", "twitter", "whatsapp"]

export async function getIncomingMessages(platform?: Platform): Promise<IncomingMessage[]> {
  const root = getProjectRoot()
  const platforms = platform ? [platform] : PLATFORMS
  const messages: IncomingMessage[] = []

  for (const p of platforms) {
    const dir = path.join(root, "watchers", "incoming", p)
    const pattern = path.join(dir, "*.json").replace(/\\/g, "/")
    const files = await fg(pattern)

    for (const filePath of files) {
      try {
        const raw = await fs.readFile(filePath, "utf-8")
        const data = JSON.parse(raw)
        messages.push({
          id: path.basename(filePath, ".json"),
          platform: p,
          from: data.from || data.sender || data.author || "Unknown",
          message: data.message || data.text || data.content || "",
          timestamp: data.timestamp || data.date || new Date().toISOString(),
          filename: path.basename(filePath),
        })
      } catch {
        // Skip malformed files
      }
    }
  }

  messages.sort((a, b) =>
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )

  return messages
}

export async function getOutgoingMessages(platform?: Platform): Promise<OutgoingMessage[]> {
  const root = getProjectRoot()
  const platforms = platform ? [platform] : PLATFORMS
  const messages: OutgoingMessage[] = []

  for (const p of platforms) {
    const dir = path.join(root, "watchers", "outgoing", p)
    const pattern = path.join(dir, "*.json").replace(/\\/g, "/")
    const files = await fg(pattern)

    for (const filePath of files) {
      try {
        const raw = await fs.readFile(filePath, "utf-8")
        const data = JSON.parse(raw)
        const filename = path.basename(filePath)
        const type = filename.startsWith("POST") ? "POST" as const : "REPLY" as const
        messages.push({
          id: path.basename(filePath, ".json"),
          platform: p,
          type,
          content: data.content || data.message || data.caption || "",
          status: data.status || "queued",
          timestamp: data.timestamp || data.created || new Date().toISOString(),
          filename,
        })
      } catch {
        // Skip malformed files
      }
    }
  }

  messages.sort((a, b) =>
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )

  return messages
}
