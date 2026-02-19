import { NextRequest, NextResponse } from "next/server"
import { approvePlan, rejectPlan, getPlan } from "@/lib/vault/plans"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const body = await req.json()
  const action = body.action as "approve" | "reject"

  const plan = await getPlan(id)
  if (!plan) {
    return NextResponse.json({ error: "Plan not found" }, { status: 404 })
  }

  if (action === "approve") {
    const updated = await approvePlan(id)
    return NextResponse.json(updated)
  } else if (action === "reject") {
    await rejectPlan(id)
    return NextResponse.json({ status: "rejected" })
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 })
}
