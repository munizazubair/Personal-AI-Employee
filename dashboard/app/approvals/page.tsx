"use client"

import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CheckCircle, XCircle, Clock } from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import type { VaultPlan } from "@/types/plan"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export default function ApprovalsPage() {
  const { data: plans, mutate } = useSWR<VaultPlan[]>(
    "/api/plans?status=pending_approval",
    fetcher,
    { refreshInterval: 5000 }
  )

  const pendingPlans = plans?.filter(p =>
    p.frontmatter.status === "pending_approval"
  ) ?? []

  async function handleAction(planId: string, action: "approve" | "reject") {
    try {
      const res = await fetch(`/api/plans/${encodeURIComponent(planId)}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      if (res.ok) {
        toast.success(action === "approve" ? "Plan approved" : "Plan rejected")
        mutate()
      } else {
        toast.error("Action failed")
      }
    } catch {
      toast.error("Network error")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Approvals</h2>
          <p className="text-muted-foreground">
            Items requiring your approve or reject decision
          </p>
        </div>
        <Badge variant="secondary" className="text-lg px-3 py-1">
          {pendingPlans.length} pending
        </Badge>
      </div>

      {pendingPlans.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle className="h-12 w-12 mx-auto text-green-500 mb-3" />
            <p className="text-lg font-medium">All caught up!</p>
            <p className="text-sm text-muted-foreground">
              No items need your approval right now
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {pendingPlans.map((plan) => (
            <Card key={plan.id} className="border-l-4 border-l-yellow-500">
              <CardContent className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-yellow-500" />
                      <span className="font-medium">{plan.filename.replace(".md", "")}</span>
                      <Badge variant="outline">{plan.folder}</Badge>
                    </div>

                    {/* Show plan body preview */}
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {plan.body?.split("\n").filter(l => l.trim() && !l.startsWith("---") && !l.startsWith("#")).slice(0, 2).join(" ") || "No description"}
                    </p>

                    {plan.frontmatter.current_step != null && (
                      <p className="text-xs text-muted-foreground">
                        Step {plan.frontmatter.current_step}
                        {plan.frontmatter.max_iterations && ` / ${plan.frontmatter.max_iterations} max`}
                      </p>
                    )}

                    <p className="text-xs text-muted-foreground">
                      Created: {new Date(plan.frontmatter.created).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link href={`/plans/${plan.id}`}>
                      <Button variant="outline" size="sm">
                        View
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="default"
                      className="bg-green-600 hover:bg-green-700"
                      onClick={() => handleAction(plan.id, "approve")}
                    >
                      <CheckCircle className="mr-1 h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleAction(plan.id, "reject")}
                    >
                      <XCircle className="mr-1 h-4 w-4" />
                      Reject
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
