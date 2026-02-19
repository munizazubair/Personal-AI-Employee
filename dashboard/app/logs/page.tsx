"use client"

import { Fragment, useState } from "react"
import { useLogs, useLogDates } from "@/lib/hooks/useLogs"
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
import { format } from "date-fns"
import { ChevronDown, ChevronRight } from "lucide-react"

export default function LogsPage() {
  const [date, setDate] = useState("all")
  const [search, setSearch] = useState("")
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null)

  const { data: dates } = useLogDates()

  const filters: Record<string, string> = {}
  if (date && date !== "all") filters.date = date
  if (search) filters.search = search

  const { data: logs, isLoading } = useLogs(filters)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 flex-wrap">
            <Select value={date} onValueChange={setDate}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Date" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                {dates?.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              placeholder="Search logs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-[300px]"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading logs...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[30px]"></TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Server</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs?.map((entry, i) => (
                  <Fragment key={i}>
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => setExpandedIdx(expandedIdx === i ? null : i)}
                    >
                      <TableCell className="w-[30px]">
                        {expandedIdx === i
                          ? <ChevronDown className="h-3 w-3" />
                          : <ChevronRight className="h-3 w-3" />}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {format(new Date(entry.timestamp), "MMM dd HH:mm:ss")}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{entry.action}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{entry.server}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            entry.result === "success"
                              ? "secondary"
                              : entry.result === "error"
                                ? "destructive"
                                : "default"
                          }
                        >
                          {entry.result}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {entry.duration_ms !== undefined ? `${entry.duration_ms}ms` : "---"}
                      </TableCell>
                    </TableRow>
                    {expandedIdx === i && (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <pre className="text-xs bg-muted p-3 rounded overflow-auto max-h-[200px] font-mono">
                            {JSON.stringify(entry, null, 2)}
                          </pre>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))}
                {logs?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No log entries found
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
