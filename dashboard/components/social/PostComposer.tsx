"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"
import { mutate } from "swr"
import {
  Linkedin,
  Facebook,
  Instagram,
  Twitter,
  Send,
  Eye,
} from "lucide-react"

const PLATFORMS = [
  { value: "linkedin", label: "LinkedIn", maxChars: 3000, icon: Linkedin, color: "text-blue-600" },
  { value: "facebook", label: "Facebook", maxChars: 63206, icon: Facebook, color: "text-blue-500" },
  { value: "instagram", label: "Instagram", maxChars: 2200, icon: Instagram, color: "text-pink-500" },
  { value: "twitter", label: "Twitter/X", maxChars: 280, icon: Twitter, color: "text-sky-500" },
]

export function PostComposer() {
  const [content, setContent] = useState("")
  const [selectedPlatforms, setSelectedPlatforms] = useState<Set<string>>(new Set())
  const [posting, setPosting] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  const togglePlatform = (platform: string) => {
    const next = new Set(selectedPlatforms)
    if (next.has(platform)) {
      next.delete(platform)
    } else {
      next.add(platform)
    }
    setSelectedPlatforms(next)
  }

  const hasOverLimit = PLATFORMS.some(
    (p) => selectedPlatforms.has(p.value) && content.length > p.maxChars
  )

  async function handleQueueForReview() {
    if (!content.trim() || selectedPlatforms.size === 0 || hasOverLimit) return
    setPosting(true)

    try {
      const results = await Promise.all(
        Array.from(selectedPlatforms).map((platform) =>
          fetch("/api/social/post", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ platform, content }),
          })
        )
      )

      const allOk = results.every((r) => r.ok)
      if (allOk) {
        toast.success(
          `Queued for ${selectedPlatforms.size} platform${selectedPlatforms.size > 1 ? "s" : ""} — go to Review & Approve tab`
        )
        setContent("")
        setSelectedPlatforms(new Set())
        setShowPreview(false)
        mutate((key: string) => typeof key === "string" && key.startsWith("/api/social"))
      } else {
        toast.error("Some posts failed to queue")
      }
    } catch {
      toast.error("Failed to queue posts")
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Compose Post</CardTitle>
          <p className="text-sm text-muted-foreground">
            Write once, queue for multiple platforms. Nothing gets posted without your approval.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Platform Selection */}
          <div>
            <p className="text-sm font-medium mb-3">Select platforms:</p>
            <div className="flex gap-3 flex-wrap">
              {PLATFORMS.map((p) => {
                const Icon = p.icon
                const isSelected = selectedPlatforms.has(p.value)
                const overLimit = isSelected && content.length > p.maxChars
                return (
                  <button
                    key={p.value}
                    onClick={() => togglePlatform(p.value)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-all ${
                      isSelected
                        ? overLimit
                          ? "border-destructive bg-destructive/10"
                          : "border-primary bg-primary/10"
                        : "border-muted hover:border-muted-foreground/30"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${p.color}`} />
                    <span className="text-sm font-medium">{p.label}</span>
                    {isSelected && content.length > 0 && (
                      <Badge
                        variant={overLimit ? "destructive" : "secondary"}
                        className="text-xs ml-1"
                      >
                        {content.length}/{p.maxChars}
                      </Badge>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <Separator />

          {/* Content */}
          <Textarea
            placeholder="Write your post content here..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={6}
            className="text-base"
          />

          {/* Actions */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPreview(!showPreview)}
                disabled={!content.trim() || selectedPlatforms.size === 0}
              >
                <Eye className="mr-1 h-4 w-4" />
                {showPreview ? "Hide Preview" : "Preview"}
              </Button>
              <span className="text-xs text-muted-foreground">
                {selectedPlatforms.size} platform{selectedPlatforms.size !== 1 ? "s" : ""} selected
              </span>
            </div>
            <Button
              onClick={handleQueueForReview}
              disabled={!content.trim() || selectedPlatforms.size === 0 || hasOverLimit || posting}
            >
              <Send className="mr-2 h-4 w-4" />
              {posting ? "Queuing..." : "Queue for Review"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Platform Previews */}
      {showPreview && content.trim() && selectedPlatforms.size > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {PLATFORMS.filter((p) => selectedPlatforms.has(p.value)).map((p) => {
            const Icon = p.icon
            const overLimit = content.length > p.maxChars
            return (
              <Card key={p.value} className={overLimit ? "border-destructive" : ""}>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${p.color}`} />
                    <CardTitle className="text-sm">{p.label} Preview</CardTitle>
                    <Badge
                      variant={overLimit ? "destructive" : "secondary"}
                      className="ml-auto text-xs"
                    >
                      {content.length}/{p.maxChars}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="rounded-lg bg-muted p-3">
                    <p className="text-sm whitespace-pre-wrap">
                      {p.value === "twitter" && content.length > 280
                        ? content.slice(0, 280)
                        : content}
                    </p>
                    {p.value === "twitter" && content.length > 280 && (
                      <p className="text-xs text-destructive mt-2">
                        Content will be truncated at 280 characters
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
