import { NextRequest, NextResponse } from "next/server"
import path from "path"
import fs from "fs/promises"
import { getProjectRoot } from "@/lib/utils"

const BOOLEAN_KEYS = [
  "DEV_MODE",
  "GMAIL_WATCHER_ENABLED",
  "FS_WATCHER_ENABLED",
  "WHATSAPP_WATCHER_ENABLED",
  "LINKEDIN_ENABLED",
  "FACEBOOK_ENABLED",
  "INSTAGRAM_ENABLED",
  "TWITTER_ENABLED",
  "ODOO_ENABLED",
]

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const line of content.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eqIdx = trimmed.indexOf("=")
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    const value = trimmed.slice(eqIdx + 1).trim()
    result[key] = value
  }
  return result
}

function serializeEnv(data: Record<string, string>, originalContent: string): string {
  const lines = originalContent.split("\n")
  const updatedKeys = new Set<string>()

  const result = lines.map((line) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) return line
    const eqIdx = trimmed.indexOf("=")
    if (eqIdx === -1) return line
    const key = trimmed.slice(0, eqIdx).trim()
    if (key in data) {
      updatedKeys.add(key)
      return `${key}=${data[key]}`
    }
    return line
  })

  // Append any new keys not in original
  for (const [key, value] of Object.entries(data)) {
    if (!updatedKeys.has(key)) {
      result.push(`${key}=${value}`)
    }
  }

  return result.join("\n")
}

export async function GET() {
  const root = getProjectRoot()
  const envPath = path.join(root, ".env")

  try {
    const content = await fs.readFile(envPath, "utf-8")
    const parsed = parseEnvFile(content)

    const settings: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (BOOLEAN_KEYS.includes(key)) {
        settings[key] = value === "true"
      } else if (!isNaN(Number(value)) && value !== "") {
        settings[key] = Number(value)
      } else {
        settings[key] = value
      }
    }

    return NextResponse.json(settings)
  } catch {
    return NextResponse.json({})
  }
}

export async function PATCH(req: NextRequest) {
  const root = getProjectRoot()
  const envPath = path.join(root, ".env")
  const updates = await req.json()

  let originalContent = ""
  try {
    originalContent = await fs.readFile(envPath, "utf-8")
  } catch {
    // .env doesn't exist yet
  }

  const stringUpdates: Record<string, string> = {}
  for (const [key, value] of Object.entries(updates)) {
    stringUpdates[key] = String(value)
  }

  const newContent = serializeEnv(stringUpdates, originalContent)
  await fs.writeFile(envPath, newContent, "utf-8")

  return NextResponse.json({ status: "ok" })
}
