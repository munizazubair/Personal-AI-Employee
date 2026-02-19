"use client"

import useSWR from "swr"
import type { VaultPlan } from "@/types/plan"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export function usePlans(filters?: Record<string, string>) {
  const params = new URLSearchParams(filters)
  const key = `/api/plans?${params.toString()}`
  return useSWR<VaultPlan[]>(key, fetcher, { refreshInterval: 5000 })
}

export function usePlan(id: string | null) {
  return useSWR<VaultPlan>(id ? `/api/plans/${id}` : null, fetcher, { refreshInterval: 5000 })
}
