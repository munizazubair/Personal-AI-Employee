import { NextResponse } from "next/server"
import { listExpenses } from "@/lib/vault/odoo"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get("limit") || "20")
    const state = searchParams.get("state") || undefined

    const expenses = await listExpenses(limit, state)
    return NextResponse.json({ expenses, total: expenses.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Odoo connection failed"
    return NextResponse.json({ expenses: [], total: 0, error: message }, { status: 200 })
  }
}
