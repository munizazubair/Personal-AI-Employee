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
  Inbox,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import type { IncomingMessage } from "@/types/message"

const PLATFORM_CONFIG: Record<
  string,
  { label: string; icon: React.ReactNode; color: string; borderColor: string }
> = {
  all: {
    label: "All",
    icon: <Inbox className="h-4 w-4" />,
    color: "",
    borderColor: "",
  },
  facebook: {
    label: "Facebook",
    icon: <Facebook className="h-4 w-4 text-blue-500" />,
    color: "bg-blue-50 dark:bg-blue-950/20",
    borderColor: "border-l-blue-500",
  },
  instagram: {
    label: "Instagram",
    icon: <Instagram className="h-4 w-4 text-pink-500" />,
    color: "bg-pink-50 dark:bg-pink-950/20",
    borderColor: "border-l-pink-500",
  },
  linkedin: {
    label: "LinkedIn",
    icon: <Linkedin className="h-4 w-4 text-blue-600" />,
    color: "bg-blue-50 dark:bg-blue-950/20",
    borderColor: "border-l-blue-600",
  },
  twitter: {
    label: "Twitter/X",
    icon: <Twitter className="h-4 w-4 text-sky-500" />,
    color: "bg-sky-50 dark:bg-sky-950/20",
    borderColor: "border-l-sky-500",
  },
  whatsapp: {
    label: "WhatsApp",
    icon: <MessageCircle className="h-4 w-4 text-green-500" />,
    color: "bg-green-50 dark:bg-green-950/20",
    borderColor: "border-l-green-500",
  },
}

const TABS = ["all", "facebook", "instagram", "linkedin", "twitter", "whatsapp"]

function MessageCard({
  msg,
  onDelete,
}: {
  msg: IncomingMessage
  onDelete: (id: string) => void
}) {
  const config = PLATFORM_CONFIG[msg.platform]
  return (
    <div className={`border rounded-lg p-4 border-l-4 ${config?.borderColor || ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            {config?.icon}
            <span className="text-sm font-semibold">{msg.from}</span>
            <Badge variant="outline" className="text-xs">
              {config?.label || msg.platform}
            </Badge>
          </div>
          <p className="text-sm leading-relaxed">{msg.message || "(no content)"}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {new Date(msg.timestamp).toLocaleString()}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            title="Delete (only if answered)"
            onClick={() => onDelete(msg.id)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function MessagesPage() {
  const [tab, setTab] = useState("all")
  const [deleting, setDeleting] = useState(false)
  const { data: allMessages, isLoading, mutate } = useIncomingMessages()

  // Count per platform
  const counts: Record<string, number> = { all: allMessages?.length ?? 0 }
  for (const msg of allMessages ?? []) {
    counts[msg.platform] = (counts[msg.platform] || 0) + 1
  }

  const filtered =
    tab === "all"
      ? allMessages
      : allMessages?.filter((m) => m.platform === tab)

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
      {/* Platform summary cards */}
      <div className="grid gap-3 md:grid-cols-5">
        {["facebook", "instagram", "linkedin", "twitter", "whatsapp"].map((platform) => {
          const config = PLATFORM_CONFIG[platform]
          const count = counts[platform] || 0
          return (
            <Card
              key={platform}
              className={`cursor-pointer transition-all border-l-4 ${config.borderColor} ${
                tab === platform ? "ring-1 ring-primary" : ""
              }`}
              onClick={() => setTab(platform)}
            >
              <CardContent className="py-3 flex items-center gap-2">
                {config.icon}
                <div className="flex-1">
                  <p className="text-sm font-medium">{config.label}</p>
                  <p className="text-lg font-bold">{count}</p>
                </div>
                {count > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    title={`Delete all answered ${config.label} messages`}
                    disabled={deleting}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeletePlatform(platform)
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Tabs + Messages */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>
              {tab === "all" ? "All Messages" : `${PLATFORM_CONFIG[tab]?.label} Messages`}
            </CardTitle>
            <div className="flex items-center gap-2">
              {tab !== "all" && (counts[tab] || 0) > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                  disabled={deleting}
                  onClick={() => handleDeletePlatform(tab)}
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  Delete all answered
                </Button>
              )}
              <Badge
                variant={tab === "all" ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => setTab("all")}
              >
                All ({counts.all})
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading messages...</p>
          ) : filtered && filtered.length > 0 ? (
            <div className="space-y-3">
              {filtered.map((msg) => (
                <MessageCard key={msg.id} msg={msg} onDelete={handleDeleteSingle} />
              ))}
            </div>
          ) : (
            <div className="py-12 text-center">
              <Inbox className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
              <p className="text-lg font-medium">No messages</p>
              <p className="text-sm text-muted-foreground">
                {tab === "all"
                  ? "No incoming messages across any platform"
                  : `No messages from ${PLATFORM_CONFIG[tab]?.label}`}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
