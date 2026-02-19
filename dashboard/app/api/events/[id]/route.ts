import { NextRequest, NextResponse } from "next/server"
import path from "path"
import { getEvent } from "@/lib/vault/events"
import { updateFrontmatter } from "@/lib/vault/frontmatter"
import { getVaultPath, filenameFromId } from "@/lib/utils"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const event = await getEvent(id)
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 })
  }
  return NextResponse.json(event)
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const event = await getEvent(id)
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 })
  }

  const updates = await req.json()
  const vault = getVaultPath()
  const filename = filenameFromId(id)
  const filePath = path.join(vault, "Needs_Action", event.folder, filename)

  await updateFrontmatter(filePath, updates)

  const updated = await getEvent(id)
  return NextResponse.json(updated)
}
