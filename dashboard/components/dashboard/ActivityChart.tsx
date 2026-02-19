"use client"

import useSWR from "swr"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export function ActivityChart() {
  const { data } = useSWR<{ date: string; count: number }[]>(
    "/api/stats/activity",
    fetcher,
    { refreshInterval: 30000 }
  )

  if (!data || data.length === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">No activity data yet</p>
  }

  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data}>
        <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
        <YAxis fontSize={12} tickLine={false} axisLine={false} />
        <Tooltip />
        <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}
