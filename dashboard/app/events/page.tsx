"use client"

import { useState } from "react"
import { useEvents } from "@/lib/hooks/useEvents"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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

export default function EventsPage() {
  const [priority, setPriority] = useState("all")
  const [status, setStatus] = useState("all")
  const [source, setSource] = useState("")

  const filters: Record<string, string> = {}
  if (priority !== "all") filters.priority = priority
  if (status !== "all") filters.status = status
  if (source) filters.source = source

  const { data: events, isLoading } = useEvents(filters)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 flex-wrap">
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                <SelectItem value="URGENT">URGENT</SelectItem>
                <SelectItem value="HIGH">HIGH</SelectItem>
                <SelectItem value="MEDIUM">MEDIUM</SelectItem>
                <SelectItem value="LOW">LOW</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
              </SelectContent>
            </Select>

            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="processing">Processing</SelectItem>
                <SelectItem value="done">Done</SelectItem>
                <SelectItem value="error">Error</SelectItem>
              </SelectContent>
            </Select>

            <Input
              placeholder="Filter by source..."
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-[200px]"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading events...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Summary</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Folder</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events?.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="max-w-[300px]">
                      <Link
                        href={`/events/${event.id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {event.frontmatter.summary?.slice(0, 60) || event.filename}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{event.frontmatter.source}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          event.frontmatter.priority === "URGENT" || event.frontmatter.priority === "HIGH"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {event.frontmatter.priority}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{event.frontmatter.status}</Badge>
                    </TableCell>
                    <TableCell>{event.folder}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {event.frontmatter.timestamp
                        ? format(new Date(event.frontmatter.timestamp), "MMM dd, HH:mm")
                        : "---"}
                    </TableCell>
                  </TableRow>
                ))}
                {events?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No events found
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
