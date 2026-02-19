"use client"

import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Bell, ClipboardCheck, MessageSquare, ScrollText, ArrowRight } from "lucide-react"
import Link from "next/link"
import { ActivityChart } from "@/components/dashboard/ActivityChart"
import type { VaultEvent } from "@/types/event"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export default function DashboardHome() {
  // Lightweight counts (just file counts, no parsing)
  const { data: counts } = useSWR<{
    events: number
    plans: number
    pendingPlans: number
    messages: number
    logs: number
  }>("/api/stats/counts", fetcher, { refreshInterval: 5000 })

  // Only load 5 recent events for the preview list
  const { data: recentEvents } = useSWR<VaultEvent[]>(
    "/api/events?limit=5",
    fetcher,
    { refreshInterval: 10000 }
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Welcome back</h2>
          <p className="text-muted-foreground">
            Your AI Employee status overview
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/plans">
            <Button variant="outline" size="sm">
              <ClipboardCheck className="mr-2 h-4 w-4" />
              Approve Plans
            </Button>
          </Link>
          <Link href="/briefings">
            <Button variant="outline" size="sm">
              Latest Briefing
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link href="/events">
          <Card className="cursor-pointer hover:bg-accent/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Events</CardTitle>
              <Bell className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{counts?.events ?? "..."}</div>
              <p className="text-xs text-muted-foreground">In Needs_Action</p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/approvals">
          <Card className="cursor-pointer hover:bg-accent/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pending Plans</CardTitle>
              <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{counts?.pendingPlans ?? "..."}</div>
              <p className="text-xs text-muted-foreground">{counts?.plans ?? 0} total plans</p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/messages">
          <Card className="cursor-pointer hover:bg-accent/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Messages</CardTitle>
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{counts?.messages ?? "..."}</div>
              <p className="text-xs text-muted-foreground">Across all platforms</p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/logs">
          <Card className="cursor-pointer hover:bg-accent/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Log Entries</CardTitle>
              <ScrollText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{counts?.logs ?? "..."}</div>
              <p className="text-xs text-muted-foreground">Today&apos;s activity</p>
            </CardContent>
          </Card>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity (Last 7 Days)</CardTitle>
        </CardHeader>
        <CardContent>
          <ActivityChart />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Events</CardTitle>
          <Link href="/events">
            <Button variant="ghost" size="sm">
              View all <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {recentEvents && recentEvents.length > 0 ? (
            <div className="space-y-3">
              {recentEvents.map((event) => (
                <div
                  key={event.id}
                  className="flex items-center justify-between border-b pb-3 last:border-0"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {event.frontmatter.summary?.slice(0, 80) || event.filename}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {event.frontmatter.source} &middot; {event.folder}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        event.frontmatter.priority === "URGENT" || event.frontmatter.priority === "HIGH"
                          ? "destructive"
                          : "secondary"
                      }
                    >
                      {event.frontmatter.priority}
                    </Badge>
                    <Badge variant="outline">{event.frontmatter.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : recentEvents ? (
            <p className="text-sm text-muted-foreground">No events found</p>
          ) : (
            <p className="text-sm text-muted-foreground">Loading events...</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
