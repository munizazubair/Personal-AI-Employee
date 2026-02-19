import { NextResponse } from "next/server"
import { getBalance } from "@/lib/vault/odoo"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const accountType = searchParams.get("account_type") || undefined

    const balance = await getBalance(accountType)
    return NextResponse.json({ balance, total: balance.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Odoo connection failed"
    return NextResponse.json({ balance: [], total: 0, error: message }, { status: 200 })
  }
}
