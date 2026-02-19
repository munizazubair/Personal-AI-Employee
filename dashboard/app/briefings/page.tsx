"use client"

import { useState } from "react"
import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { FileText } from "lucide-react"
import type { VaultBriefing } from "@/types/briefing"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export default function BriefingsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { data: briefings } = useSWR<VaultBriefing[]>("/api/briefings", fetcher, {
    refreshInterval: 30000,
  })
  const { data: selected } = useSWR<VaultBriefing>(
    selectedId ? `/api/briefings?id=${selectedId}` : null,
    fetcher
  )

  // Auto-select latest briefing
  const effectiveSelected = selected || (briefings && briefings.length > 0 && !selectedId ? briefings[0] : null)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">CEO Briefings</h2>
          <p className="text-sm text-muted-foreground">
            AI-generated business summaries and status reports
          </p>
        </div>
        <Badge variant="secondary">{briefings?.length ?? 0} briefings</Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {/* Briefing List */}
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Briefings</h3>
          {briefings?.map((b) => (
            <Card
              key={b.id}
              className={`cursor-pointer transition-colors ${
                (selectedId === b.id || (!selectedId && briefings[0]?.id === b.id))
                  ? "border-primary ring-1 ring-primary"
                  : "hover:border-primary/50"
              }`}
              onClick={() => setSelectedId(b.id)}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">
                      {b.filename.replace("CEO_Briefing_", "").replace(".md", "")}
                    </span>
                  </div>
                  <Badge variant="outline">{b.frontmatter.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {b.frontmatter.period_start} to {b.frontmatter.period_end}
                </p>
              </CardContent>
            </Card>
          ))}
          {briefings?.length === 0 && (
            <p className="text-sm text-muted-foreground">No briefings found</p>
          )}
        </div>

        {/* Briefing Content */}
        <div className="md:col-span-2">
          {effectiveSelected ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">
                    CEO Briefing: {effectiveSelected.filename.replace("CEO_Briefing_", "").replace(".md", "")}
                  </CardTitle>
                  <Badge variant={effectiveSelected.frontmatter.status === "generated" ? "default" : "secondary"}>
                    {effectiveSelected.frontmatter.status}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Period: {effectiveSelected.frontmatter.period_start} to {effectiveSelected.frontmatter.period_end}
                  {" | "}Generated: {new Date(effectiveSelected.frontmatter.generated).toLocaleString()}
                </p>
              </CardHeader>
              <CardContent>
                <div className="prose prose-sm dark:prose-invert max-w-none prose-headings:text-base prose-table:text-sm prose-td:py-1 prose-th:py-1">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {effectiveSelected.body}
                  </ReactMarkdown>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p className="text-lg font-medium">No briefing selected</p>
                <p className="text-sm">Select a briefing from the list or generate one</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
