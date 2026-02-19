import path from "path"
import fg from "fast-glob"
import { getVaultPath, sanitizeId, filenameFromId } from "@/lib/utils"
import { parseMarkdownFile } from "./frontmatter"
import type { EventFrontmatter, VaultEvent } from "@/types/event"

export async function getEventCount(): Promise<{ total: number; byPriority: Record<string, number> }> {
  const vault = getVaultPath()
  const byPriority: Record<string, number> = {}
  let total = 0

  for (const folder of ["Business", "Personal"]) {
    const dir = path.join(vault, "Needs_Action", folder)
    const pattern = path.join(dir, "*.md").replace(/\\/g, "/")
    const files = await fg(pattern)
    total += files.length
  }

  return { total, byPriority }
}

export async function getEvents(filters?: {
  category?: string;
  status?: string;
  priority?: string;
  source?: string;
  folder?: string;
  limit?: number;
  offset?: number;
}): Promise<VaultEvent[]> {
  const vault = getVaultPath()
  const folders: Array<"Business" | "Personal"> =
    filters?.folder ? [filters.folder as "Business" | "Personal"] : ["Business", "Personal"]
  const limit = filters?.limit ?? 50
  const offset = filters?.offset ?? 0

  const events: VaultEvent[] = []

  for (const folder of folders) {
    const dir = path.join(vault, "Needs_Action", folder)
    const pattern = path.join(dir, "*.md").replace(/\\/g, "/")
    const files = await fg(pattern)

    // Sort files by name descending (most recent first) to avoid parsing everything
    files.sort().reverse()

    for (const filePath of files) {
      try {
        const { frontmatter, body } = await parseMarkdownFile<EventFrontmatter>(filePath)
        const filename = path.basename(filePath)

        if (filters?.category && frontmatter.category !== filters.category) continue
        if (filters?.status && frontmatter.status !== filters.status) continue
        if (filters?.priority && frontmatter.priority !== filters.priority) continue
        if (filters?.source && frontmatter.source !== filters.source) continue

        events.push({
          id: sanitizeId(filename),
          filename,
          folder,
          frontmatter,
          body: "", // Don't include body in list view for performance
        })
      } catch {
        // Skip files that can't be parsed
      }
    }
  }

  events.sort((a, b) =>
    new Date(b.frontmatter.timestamp).getTime() - new Date(a.frontmatter.timestamp).getTime()
  )

  return events.slice(offset, offset + limit)
}

export async function getEvent(id: string): Promise<VaultEvent | null> {
  const vault = getVaultPath()
  const filename = filenameFromId(id)

  // Try both folders
  for (const folder of ["Business", "Personal"] as const) {
    const filePath = path.join(vault, "Needs_Action", folder, filename)
    try {
      const { frontmatter, body } = await parseMarkdownFile<EventFrontmatter>(filePath)
      return {
        id,
        filename,
        folder,
        frontmatter,
        body,
      }
    } catch {
      // File not in this folder, try next
    }
  }

  return null
}
