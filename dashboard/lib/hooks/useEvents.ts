"use client"

import useSWR from "swr"
import type { VaultEvent } from "@/types/event"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export function useEvents(filters?: Record<string, string>) {
  const params = new URLSearchParams(filters)
  const key = `/api/events?${params.toString()}`
  return useSWR<VaultEvent[]>(key, fetcher, { refreshInterval: 5000 })
}

export function useEvent(id: string | null) {
  return useSWR<VaultEvent>(id ? `/api/events/${id}` : null, fetcher, { refreshInterval: 5000 })
}
