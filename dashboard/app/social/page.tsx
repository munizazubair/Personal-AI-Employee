"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PostComposer } from "@/components/social/PostComposer"
import { PlatformDMs } from "@/components/social/PlatformDMs"
import { PendingPosts } from "@/components/social/PendingPosts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useOutgoingMessages } from "@/lib/hooks/useMessages"

export default function SocialPage() {
  const [tab, setTab] = useState("review")
  const { data: outgoing } = useOutgoingMessages()

  const pendingCount = outgoing?.filter((m) => m.status === "queued").length ?? 0

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Social Media Hub</h2>
          <p className="text-sm text-muted-foreground">
            Review, approve, and manage posts across all platforms
          </p>
        </div>
        {pendingCount > 0 && (
          <Badge variant="default" className="text-sm px-3 py-1">
            {pendingCount} pending approval
          </Badge>
        )}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="review">
            Review & Approve {pendingCount > 0 && `(${pendingCount})`}
          </TabsTrigger>
          <TabsTrigger value="compose">Compose New</TabsTrigger>
          <TabsTrigger value="dms">Messages by Platform</TabsTrigger>
        </TabsList>

        <TabsContent value="review" className="mt-4">
          <PendingPosts />
        </TabsContent>

        <TabsContent value="compose" className="mt-4">
          <PostComposer />
        </TabsContent>

        <TabsContent value="dms" className="mt-4">
          <PlatformDMs />
        </TabsContent>
      </Tabs>
    </div>
  )
}
