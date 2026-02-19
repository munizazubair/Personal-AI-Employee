import path from "path"
import fs from "fs/promises"
import fg from "fast-glob"
import { getVaultPath } from "@/lib/utils"
import type { LogEntry } from "@/types/log"

export async function getLogs(filters?: {
  date?: string;
  action?: string;
  server?: string;
  result?: string;
  search?: string;
  limit?: number;
}): Promise<LogEntry[]> {
  const vault = getVaultPath()
  const logsDir = path.join(vault, "Logs")

  let files: string[]
  if (filters?.date) {
    const filePath = path.join(logsDir, `${filters.date}.json`)
    try {
      await fs.access(filePath)
      files = [filePath]
    } catch {
      return []
    }
  } else {
    // Default: only load today's logs to avoid scanning everything
    const today = new Date().toISOString().slice(0, 10)
    const todayFile = path.join(logsDir, `${today}.json`)
    try {
      await fs.access(todayFile)
      files = [todayFile]
    } catch {
      files = []
    }
  }

  const entries: LogEntry[] = []

  for (const filePath of files) {
    try {
      const raw = await fs.readFile(filePath, "utf-8")
      const lines = raw.trim().split("\n").filter(Boolean)

      for (const line of lines) {
        try {
          const entry: LogEntry = JSON.parse(line)

          if (filters?.action && !entry.action.includes(filters.action)) continue
          if (filters?.server && entry.server !== filters.server) continue
          if (filters?.result && entry.result !== filters.result) continue
          if (filters?.search) {
            const searchLower = filters.search.toLowerCase()
            const haystack = JSON.stringify(entry).toLowerCase()
            if (!haystack.includes(searchLower)) continue
          }

          entries.push(entry)
        } catch {
          // Skip malformed lines
        }
      }
    } catch {
      // Skip unreadable files
    }
  }

  entries.sort((a, b) =>
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )

  const limit = filters?.limit ?? 200
  return entries.slice(0, limit)
}

export async function getLogDates(): Promise<string[]> {
  const vault = getVaultPath()
  const logsDir = path.join(vault, "Logs")
  const pattern = path.join(logsDir, "*.json").replace(/\\/g, "/")
  const files = await fg(pattern)

  return files
    .map(f => path.basename(f, ".json"))
    .filter(name => /^\d{4}-\d{2}-\d{2}$/.test(name))
    .sort()
    .reverse()
}
