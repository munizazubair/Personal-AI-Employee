"use client"

import { useState } from "react"
import { useOutgoingMessages } from "@/lib/hooks/useMessages"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { toast } from "sonner"
import { mutate } from "swr"
import {
  Linkedin,
  Facebook,
  Instagram,
  Twitter,
  Check,
  X,
  Eye,
} from "lucide-react"

const PLATFORM_ICONS: Record<string, React.ReactNode> = {
  linkedin: <Linkedin className="h-5 w-5 text-blue-600" />,
  facebook: <Facebook className="h-5 w-5 text-blue-500" />,
  instagram: <Instagram className="h-5 w-5 text-pink-500" />,
  twitter: <Twitter className="h-5 w-5 text-sky-500" />,
}

const PLATFORM_COLORS: Record<string, string> = {
  linkedin: "border-l-blue-600",
  facebook: "border-l-blue-500",
  instagram: "border-l-pink-500",
  twitter: "border-l-sky-500",
}

const PLATFORM_LABELS: Record<string, string> = {
  linkedin: "LinkedIn",
  facebook: "Facebook",
  instagram: "Instagram",
  twitter: "Twitter/X",
  whatsapp: "WhatsApp",
}

export function PendingPosts() {
  const { data: outgoing, isLoading } = useOutgoingMessages()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const pendingPosts = outgoing?.filter((m) => m.status === "queued") ?? []

  // Group by platform
  const byPlatform = pendingPosts.reduce(
    (acc, msg) => {
      if (!acc[msg.platform]) acc[msg.platform] = []
      acc[msg.platform].push(msg)
      return acc
    },
    {} as Record<string, typeof pendingPosts>
  )

  const toggleSelect = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) {
      next.delete(id)
    } else {
      next.add(id)
    }
    setSelected(next)
  }

  const selectAll = () => {
    if (selected.size === pendingPosts.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(pendingPosts.map((p) => p.id)))
    }
  }

  async function handleBulkAction(action: "approve" | "reject") {
    if (selected.size === 0) {
      toast.error("Select posts to " + action)
      return
    }

    const res = await fetch("/api/social/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: Array.from(selected), action }),
    })

    if (res.ok) {
      const result = await res.json()
      toast.success(`${result.count} posts ${action}d`)
      setSelected(new Set())
      mutate((key: string) => typeof key === "string" && key.startsWith("/api/social"))
    } else {
      toast.error(`Failed to ${action} posts`)
    }
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading posts...</p>
  }

  if (pendingPosts.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Check className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-lg font-medium">All caught up!</p>
          <p className="text-sm text-muted-foreground">
            No posts waiting for your approval
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* Bulk Actions Bar */}
      <Card>
        <CardContent className="py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={selectAll}>
              {selected.size === pendingPosts.length ? "Deselect All" : "Select All"}
            </Button>
            <span className="text-sm text-muted-foreground">
              {selected.size} of {pendingPosts.length} selected
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="default"
              disabled={selected.size === 0}
              onClick={() => handleBulkAction("approve")}
            >
              <Check className="mr-1 h-4 w-4" /> Approve Selected
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={selected.size === 0}
              onClick={() => handleBulkAction("reject")}
            >
              <X className="mr-1 h-4 w-4" /> Reject Selected
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Per-platform grouped posts */}
      {Object.entries(byPlatform).map(([platform, posts]) => (
        <Card key={platform}>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              {PLATFORM_ICONS[platform]}
              <CardTitle className="text-base">
                {PLATFORM_LABELS[platform] || platform}
              </CardTitle>
              <Badge variant="secondary">{posts.length} pending</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {posts.map((post) => (
              <div
                key={post.id}
                className={`border rounded-lg p-4 border-l-4 ${PLATFORM_COLORS[platform] || ""} ${
                  selected.has(post.id) ? "bg-accent/50 ring-1 ring-primary" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    <Switch
                      checked={selected.has(post.id)}
                      onCheckedChange={() => toggleSelect(post.id)}
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {post.type}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {new Date(post.timestamp).toLocaleString()}
                        </span>
                      </div>

                      {/* Preview: always show truncated, click to expand */}
                      <div
                        className="cursor-pointer"
                        onClick={() =>
                          setExpandedId(expandedId === post.id ? null : post.id)
                        }
                      >
                        {expandedId === post.id ? (
                          <p className="text-sm whitespace-pre-wrap">{post.content}</p>
                        ) : (
                          <p className="text-sm">
                            {post.content.slice(0, 140)}
                            {post.content.length > 140 && (
                              <span className="text-muted-foreground"> ...click to expand</span>
                            )}
                          </p>
                        )}
                      </div>

                      {/* Character count */}
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="text-xs font-mono"
                        >
                          {post.content.length} chars
                        </Badge>
                        {platform === "twitter" && post.content.length > 280 && (
                          <Badge variant="destructive" className="text-xs">
                            Over 280 limit!
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-item quick actions */}
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setExpandedId(expandedId === post.id ? null : post.id)
                      }
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
