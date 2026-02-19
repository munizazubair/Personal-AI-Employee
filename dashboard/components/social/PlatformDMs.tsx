"use client"

import { useState } from "react"
import { useIncomingMessages } from "@/lib/hooks/useMessages"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Linkedin,
  Facebook,
  Instagram,
  Twitter,
  MessageCircle,
  ChevronDown,
  ChevronRight,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import type { IncomingMessage } from "@/types/message"

const PLATFORM_CONFIG: Record<
  string,
  { label: string; icon: React.ReactNode; color: string }
> = {
  facebook: {
    label: "Facebook",
    icon: <Facebook className="h-5 w-5 text-blue-500" />,
    color: "border-l-blue-500",
  },
  instagram: {
    label: "Instagram",
    icon: <Instagram className="h-5 w-5 text-pink-500" />,
    color: "border-l-pink-500",
  },
  linkedin: {
    label: "LinkedIn",
    icon: <Linkedin className="h-5 w-5 text-blue-600" />,
    color: "border-l-blue-600",
  },
  twitter: {
    label: "Twitter/X",
    icon: <Twitter className="h-5 w-5 text-sky-500" />,
    color: "border-l-sky-500",
  },
  whatsapp: {
    label: "WhatsApp",
    icon: <MessageCircle className="h-5 w-5 text-green-500" />,
    color: "border-l-green-500",
  },
}

const PLATFORMS = ["facebook", "instagram", "linkedin", "twitter", "whatsapp"]

export function PlatformDMs() {
  const { data: allMessages, isLoading, mutate } = useIncomingMessages()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [deleting, setDeleting] = useState(false)

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading messages...</p>
  }

  // Group by platform
  const byPlatform: Record<string, IncomingMessage[]> = {}
  for (const platform of PLATFORMS) {
    byPlatform[platform] = allMessages?.filter((m) => m.platform === platform) ?? []
  }

  function togglePlatform(platform: string) {
    setExpanded(prev => ({ ...prev, [platform]: !prev[platform] }))
  }

  async function handleDeleteSingle(id: string) {
    try {
      const res = await fetch("/api/messages/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [id] }),
      })
      const data = await res.json()
      if (data.deleted > 0) {
        toast.success("Message deleted")
        mutate()
      } else {
        toast.info("Message preserved — not yet answered")
      }
    } catch {
      toast.error("Failed to delete message")
    }
  }

  async function handleDeletePlatform(platform: string) {
    setDeleting(true)
    try {
      const res = await fetch("/api/messages/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform }),
      })
      const data = await res.json()
      if (data.deleted > 0) {
        toast.success(`Deleted ${data.deleted} answered message${data.deleted !== 1 ? "s" : ""} from ${PLATFORM_CONFIG[platform]?.label}`)
      } else {
        toast.info("No answered messages to delete")
      }
      if (data.skipped > 0) {
        toast.info(`${data.skipped} unanswered message${data.skipped !== 1 ? "s" : ""} preserved`)
      }
      mutate()
    } catch {
      toast.error("Failed to delete messages")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Overview */}
      <div className="grid gap-3 md:grid-cols-5">
        {PLATFORMS.map((platform) => {
          const config = PLATFORM_CONFIG[platform]
          const count = byPlatform[platform].length
          return (
            <Card
              key={platform}
              className={`border-l-4 ${config.color} cursor-pointer hover:bg-accent/50 transition-colors`}
              onClick={() => togglePlatform(platform)}
            >
              <CardContent className="py-3 flex items-center gap-2">
                {config.icon}
                <div className="flex-1">
                  <p className="text-sm font-medium">{config.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {count} message{count !== 1 ? "s" : ""}
                  </p>
                </div>
                {expanded[platform] ? (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Collapsible per-platform message lists */}
      {PLATFORMS.map((platform) => {
        const config = PLATFORM_CONFIG[platform]
        const messages = byPlatform[platform]
        const isOpen = expanded[platform]

        if (!isOpen) return null

        return (
          <Card key={platform} className="animate-in slide-in-from-top-2 duration-200">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {config.icon}
                  <CardTitle className="text-base">{config.label} Messages</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  {messages.length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                      disabled={deleting}
                      onClick={() => handleDeletePlatform(platform)}
                    >
                      <Trash2 className="mr-1 h-3 w-3" />
                      Delete answered
                    </Button>
                  )}
                  <Badge variant="secondary">
                    {messages.length} message{messages.length !== 1 ? "s" : ""}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => togglePlatform(platform)}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {messages.length > 0 ? (
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`border rounded-lg p-3 border-l-4 ${config.color}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold">{msg.from}</span>
                            <span className="text-xs text-muted-foreground">
                              {new Date(msg.timestamp).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {msg.message || "(no content)"}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                          title="Delete (only if answered)"
                          onClick={() => handleDeleteSingle(msg.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No messages from {config.label}
                </p>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
