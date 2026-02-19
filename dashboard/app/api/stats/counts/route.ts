import { NextResponse } from "next/server"
import path from "path"
import fg from "fast-glob"
import { getVaultPath, getProjectRoot } from "@/lib/utils"

export async function GET() {
  const vault = getVaultPath()
  const root = getProjectRoot()

  // Count events (just file count, no parsing)
  let eventCount = 0
  for (const folder of ["Business", "Personal"]) {
    const pattern = path.join(vault, "Needs_Action", folder, "*.md").replace(/\\/g, "/")
    const files = await fg(pattern)
    eventCount += files.length
  }

  // Count plans
  let planCount = 0
  let pendingPlanCount = 0
  for (const loc of ["Plans", "Pending_Approval"]) {
    for (const folder of ["Business", "Personal"]) {
      const pattern = path.join(vault, loc, folder, "*.md").replace(/\\/g, "/")
      const files = await fg(pattern)
      planCount += files.length
      if (loc === "Pending_Approval") pendingPlanCount += files.length
    }
  }

  // Count messages (just file count)
  let messageCount = 0
  const platforms = ["facebook", "instagram", "linkedin", "twitter", "whatsapp"]
  for (const p of platforms) {
    const pattern = path.join(root, "watchers", "incoming", p, "*.json").replace(/\\/g, "/")
    const files = await fg(pattern)
    messageCount += files.length
  }

  // Count today's logs (just line count)
  let logCount = 0
  const today = new Date().toISOString().slice(0, 10)
  const logFile = path.join(vault, "Logs", `${today}.json`)
  try {
    const fs = await import("fs/promises")
    const raw = await fs.readFile(logFile, "utf-8")
    logCount = raw.trim().split("\n").filter(Boolean).length
  } catch {
    // No logs today
  }

  return NextResponse.json({
    events: eventCount,
    plans: planCount,
    pendingPlans: pendingPlanCount,
    messages: messageCount,
    logs: logCount,
  })
}
