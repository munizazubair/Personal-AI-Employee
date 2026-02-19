import { NextResponse } from "next/server"
import { listInvoices } from "@/lib/vault/odoo"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get("limit") || "20")
    const state = searchParams.get("state") || undefined
    const moveType = searchParams.get("move_type") || undefined

    const invoices = await listInvoices(limit, state, moveType)
    return NextResponse.json({ invoices, total: invoices.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Odoo connection failed"
    return NextResponse.json({ invoices: [], total: 0, error: message }, { status: 200 })
  }
}
