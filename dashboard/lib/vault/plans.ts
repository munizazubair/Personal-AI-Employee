import path from "path"
import fs from "fs/promises"
import fg from "fast-glob"
import { getVaultPath, sanitizeId } from "@/lib/utils"
import { parseMarkdownFile, updateFrontmatter } from "./frontmatter"
import type { PlanFrontmatter, VaultPlan } from "@/types/plan"

export async function getPlans(filters?: {
  status?: string;
  folder?: string;
  location?: string;
}): Promise<VaultPlan[]> {
  const vault = getVaultPath()
  const locations: Array<"Plans" | "Pending_Approval"> =
    filters?.location
      ? [filters.location as "Plans" | "Pending_Approval"]
      : ["Plans", "Pending_Approval"]
  const folders: Array<"Business" | "Personal"> =
    filters?.folder ? [filters.folder as "Business" | "Personal"] : ["Business", "Personal"]

  const plans: VaultPlan[] = []

  for (const loc of locations) {
    for (const folder of folders) {
      const dir = path.join(vault, loc, folder)
      const pattern = path.join(dir, "*.md").replace(/\\/g, "/")
      const files = await fg(pattern)

      for (const filePath of files) {
        try {
          const { frontmatter, body } = await parseMarkdownFile<PlanFrontmatter>(filePath)
          const filename = path.basename(filePath)

          if (filters?.status && frontmatter.status !== filters.status) continue

          plans.push({
            id: sanitizeId(`${loc}/${folder}/${filename}`),
            filename,
            folder,
            location: loc,
            frontmatter,
            body,
          })
        } catch {
          // Skip files that can't be parsed
        }
      }
    }
  }

  plans.sort((a, b) =>
    new Date(b.frontmatter.created).getTime() - new Date(a.frontmatter.created).getTime()
  )

  return plans
}

export async function getPlan(id: string): Promise<VaultPlan | null> {
  const plans = await getPlans()
  return plans.find(p => p.id === id) ?? null
}

export async function approvePlan(id: string): Promise<VaultPlan | null> {
  const plan = await getPlan(id)
  if (!plan) return null

  const vault = getVaultPath()
  const srcPath = path.join(vault, plan.location, plan.folder, plan.filename)
  const destDir = path.join(vault, "Plans", plan.folder)
  const destPath = path.join(destDir, plan.filename)

  // Update frontmatter
  await updateFrontmatter(srcPath, { status: "approved" })

  // Move from Pending_Approval to Plans (if not already there)
  if (plan.location === "Pending_Approval") {
    await fs.mkdir(destDir, { recursive: true })
    await fs.rename(srcPath, destPath)
  }

  return getPlan(sanitizeId(`Plans/${plan.folder}/${plan.filename}`))
}

export async function rejectPlan(id: string): Promise<void> {
  const plan = await getPlan(id)
  if (!plan) return

  const vault = getVaultPath()
  const filePath = path.join(vault, plan.location, plan.folder, plan.filename)
  await updateFrontmatter(filePath, { status: "rejected" })
}
