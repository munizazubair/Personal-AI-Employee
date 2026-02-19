"use client"

import { usePlans } from "@/lib/hooks/usePlans"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import Link from "next/link"
import { format } from "date-fns"
import { toast } from "sonner"
import { mutate } from "swr"

export default function PlansPage() {
  const { data: plans, isLoading } = usePlans()

  async function handleApprove(id: string) {
    const res = await fetch(`/api/plans/${id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve" }),
    })
    if (res.ok) {
      toast.success("Plan approved")
      mutate((key: string) => typeof key === "string" && key.startsWith("/api/plans"))
    } else {
      toast.error("Failed to approve plan")
    }
  }

  async function handleReject(id: string) {
    const res = await fetch(`/api/plans/${id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reject" }),
    })
    if (res.ok) {
      toast.success("Plan rejected")
      mutate((key: string) => typeof key === "string" && key.startsWith("/api/plans"))
    } else {
      toast.error("Failed to reject plan")
    }
  }

  const statusColor = (status: string) => {
    switch (status) {
      case "pending_approval": return "default" as const
      case "approved": return "secondary" as const
      case "completed": return "secondary" as const
      case "rejected": return "destructive" as const
      case "blocked": return "destructive" as const
      default: return "outline" as const
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading plans...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Folder</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans?.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell>
                      <Link
                        href={`/plans/${plan.id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {plan.filename}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">{plan.frontmatter.action}</TableCell>
                    <TableCell>
                      <Badge variant={statusColor(plan.frontmatter.status)}>
                        {plan.frontmatter.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{plan.location}</Badge>
                    </TableCell>
                    <TableCell>{plan.folder}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {plan.frontmatter.created
                        ? format(new Date(plan.frontmatter.created), "MMM dd, HH:mm")
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {(plan.frontmatter.status === "pending_approval" ||
                        plan.location === "Pending_Approval") && (
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => handleApprove(plan.id)}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleReject(plan.id)}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {plans?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      No plans found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
