import { NextRequest, NextResponse } from "next/server"
import { getPlans } from "@/lib/vault/plans"

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const filters = {
    status: searchParams.get("status") || undefined,
    folder: searchParams.get("folder") || undefined,
    location: searchParams.get("location") || undefined,
  }

  const plans = await getPlans(filters)
  return NextResponse.json(plans)
}
