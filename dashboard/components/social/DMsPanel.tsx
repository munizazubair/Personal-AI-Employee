"use client"

import { useState } from "react"
import { useIncomingMessages } from "@/lib/hooks/useMessages"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Platform } from "@/types/message"

const PLATFORMS: { value: string; label: string }[] = [
  { value: "all", label: "All Platforms" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "twitter", label: "Twitter/X" },
  { value: "whatsapp", label: "WhatsApp" },
]

export function DMsPanel() {
  const [platform, setPlatform] = useState("all")
  const { data: messages, isLoading } = useIncomingMessages(
    platform === "all" ? undefined : platform
  )

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Incoming DMs</CardTitle>
        <Select value={platform} onValueChange={setPlatform}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLATFORMS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading messages...</p>
        ) : messages && messages.length > 0 ? (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className="flex items-start justify-between border-b pb-3 last:border-0">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{msg.platform}</Badge>
                    <span className="text-sm font-medium">{msg.from}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{msg.message?.slice(0, 120)}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {msg.timestamp}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No incoming messages</p>
        )}
      </CardContent>
    </Card>
  )
}
