"use client"

import useSWR from "swr"
import type { IncomingMessage, OutgoingMessage } from "@/types/message"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export function useIncomingMessages(platform?: string) {
  const params = platform ? `?platform=${platform}` : ""
  return useSWR<IncomingMessage[]>(`/api/messages${params}`, fetcher, { refreshInterval: 5000 })
}

export function useOutgoingMessages(platform?: string) {
  const params = platform ? `?platform=${platform}` : ""
  return useSWR<OutgoingMessage[]>(`/api/social/queue${params}`, fetcher, { refreshInterval: 5000 })
}
