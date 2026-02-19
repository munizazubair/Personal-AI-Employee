"use client"

import { use } from "react"
import { useEvent } from "@/lib/hooks/useEvents"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

export default function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data: event, isLoading } = useEvent(id)

  if (isLoading) {
    return <p className="text-muted-foreground">Loading event...</p>
  }

  if (!event) {
    return <p className="text-muted-foreground">Event not found</p>
  }

  const fm = event.frontmatter

  return (
    <div className="space-y-4">
      <Link href="/events">
        <Button variant="ghost" size="sm">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Events
        </Button>
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {fm.summary?.slice(0, 100) || event.filename}
            </CardTitle>
            <div className="flex gap-2">
              <Badge
                variant={
                  fm.priority === "URGENT" || fm.priority === "HIGH" ? "destructive" : "secondary"
                }
              >
                {fm.priority}
              </Badge>
              <Badge variant="outline">{fm.status}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm mb-6">
            <div>
              <span className="text-muted-foreground">Source:</span> {fm.source}
            </div>
            <div>
              <span className="text-muted-foreground">From:</span> {fm.from}
            </div>
            <div>
              <span className="text-muted-foreground">Category:</span> {fm.category}
            </div>
            <div>
              <span className="text-muted-foreground">Folder:</span> {event.folder}
            </div>
            <div>
              <span className="text-muted-foreground">Detected by:</span> {fm.detected_by}
            </div>
            <div>
              <span className="text-muted-foreground">Timestamp:</span> {fm.timestamp}
            </div>
          </div>

          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{event.body}</ReactMarkdown>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
