import path from "path"
import fg from "fast-glob"
import { getVaultPath, sanitizeId } from "@/lib/utils"
import { parseMarkdownFile } from "./frontmatter"
import type { BriefingFrontmatter, VaultBriefing } from "@/types/briefing"

export async function getBriefings(): Promise<VaultBriefing[]> {
  const vault = getVaultPath()
  const dir = path.join(vault, "Briefings")
  const pattern = path.join(dir, "*.md").replace(/\\/g, "/")
  const files = await fg(pattern)
  const briefings: VaultBriefing[] = []

  for (const filePath of files) {
    try {
      const { frontmatter, body } = await parseMarkdownFile<BriefingFrontmatter>(filePath)
      const filename = path.basename(filePath)
      briefings.push({
        id: sanitizeId(filename),
        filename,
        frontmatter,
        body,
      })
    } catch {
      // Skip files that can't be parsed
    }
  }

  briefings.sort((a, b) =>
    new Date(b.frontmatter.generated).getTime() - new Date(a.frontmatter.generated).getTime()
  )

  return briefings
}

export async function getBriefing(id: string): Promise<VaultBriefing | null> {
  const briefings = await getBriefings()
  return briefings.find(b => b.id === id) ?? null
}
