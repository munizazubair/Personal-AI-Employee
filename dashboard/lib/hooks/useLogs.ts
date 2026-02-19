"use client"

import useSWR from "swr"
import type { LogEntry } from "@/types/log"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export function useLogs(filters?: Record<string, string>) {
  const params = new URLSearchParams(filters)
  const key = `/api/logs?${params.toString()}`
  return useSWR<LogEntry[]>(key, fetcher, { refreshInterval: 5000 })
}

export function useLogDates() {
  return useSWR<string[]>("/api/logs/dates", fetcher, { refreshInterval: 30000 })
}
