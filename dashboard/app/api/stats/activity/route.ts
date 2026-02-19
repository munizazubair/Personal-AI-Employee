import { NextResponse } from "next/server"
import path from "path"
import fs from "fs/promises"
import { getVaultPath } from "@/lib/utils"
import { format, subDays } from "date-fns"

export async function GET() {
  const vault = getVaultPath()
  const days = 7
  const result: { date: string; count: number }[] = []

  for (let i = days - 1; i >= 0; i--) {
    const d = subDays(new Date(), i)
    const dateStr = format(d, "yyyy-MM-dd")
    const logFile = path.join(vault, "Logs", `${dateStr}.json`)
    let count = 0

    try {
      const raw = await fs.readFile(logFile, "utf-8")
      count = raw.trim().split("\n").filter(Boolean).length
    } catch {
      // No log file for this day
    }

    result.push({ date: format(d, "MMM dd"), count })
  }

  return NextResponse.json(result)
}
