"use client"

import { use } from "react"
import { usePlan } from "@/lib/hooks/usePlans"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { toast } from "sonner"
import { mutate } from "swr"

export default function PlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data: plan, isLoading } = usePlan(id)

  async function handleAction(action: "approve" | "reject") {
    const res = await fetch(`/api/plans/${id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    if (res.ok) {
      toast.success(`Plan ${action}d`)
      mutate((key: string) => typeof key === "string" && key.startsWith("/api/plans"))
    } else {
      toast.error(`Failed to ${action} plan`)
    }
  }

  if (isLoading) return <p className="text-muted-foreground">Loading plan...</p>
  if (!plan) return <p className="text-muted-foreground">Plan not found</p>

  const fm = plan.frontmatter
  const isPending = fm.status === "pending_approval" || plan.location === "Pending_Approval"

  return (
    <div className="space-y-4">
      <Link href="/plans">
        <Button variant="ghost" size="sm">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Plans
        </Button>
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{plan.filename}</CardTitle>
            <div className="flex gap-2">
              <Badge variant="outline">{fm.status}</Badge>
              <Badge variant="outline">{plan.location}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm mb-6">
            <div><span className="text-muted-foreground">Action:</span> {fm.action}</div>
            <div><span className="text-muted-foreground">Folder:</span> {plan.folder}</div>
            <div><span className="text-muted-foreground">Created:</span> {fm.created}</div>
            <div><span className="text-muted-foreground">Updated:</span> {fm.updated || "—"}</div>
          </div>

          {isPending && (
            <div className="flex gap-2 mb-6">
              <Button onClick={() => handleAction("approve")}>Approve Plan</Button>
              <Button variant="destructive" onClick={() => handleAction("reject")}>
                Reject Plan
              </Button>
            </div>
          )}

          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{plan.body}</ReactMarkdown>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
