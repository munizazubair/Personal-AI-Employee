"use client"

import { useOutgoingMessages } from "@/lib/hooks/useMessages"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function QueueStatus() {
  const { data: messages, isLoading } = useOutgoingMessages()

  return (
    <Card>
      <CardHeader>
        <CardTitle>Outgoing Queue</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading queue...</p>
        ) : messages && messages.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Platform</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Content</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {messages.map((msg) => (
                <TableRow key={msg.id}>
                  <TableCell>
                    <Badge variant="outline">{msg.platform}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{msg.type}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[300px] truncate text-sm">
                    {msg.content?.slice(0, 80)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        msg.status === "sent"
                          ? "secondary"
                          : msg.status === "failed"
                            ? "destructive"
                            : "default"
                      }
                    >
                      {msg.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {msg.timestamp}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-muted-foreground">No outgoing messages in queue</p>
        )}
      </CardContent>
    </Card>
  )
}
