"use client"

import useSWR, { mutate } from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"
import type { Settings } from "@/types/settings"

const fetcher = (url: string) => fetch(url).then(res => res.json())

export default function SettingsPage() {
  const { data: settings } = useSWR<Settings>("/api/settings", fetcher, {
    refreshInterval: 10000,
  })

  async function updateSetting(key: string, value: unknown) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: value }),
    })
    if (res.ok) {
      toast.success(`${key} updated`)
      mutate("/api/settings")
    } else {
      toast.error("Failed to update setting")
    }
  }

  if (!settings) return <p className="text-muted-foreground">Loading settings...</p>

  return (
    <div className="space-y-6 max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>System</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Dev Mode</p>
              <p className="text-xs text-muted-foreground">Actions are dry-run only</p>
            </div>
            <Switch
              checked={!!settings.DEV_MODE}
              onCheckedChange={(v) => updateSetting("DEV_MODE", v)}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Polling Interval</p>
              <p className="text-xs text-muted-foreground">Seconds between watcher cycles</p>
            </div>
            <Input
              type="number"
              className="w-[100px]"
              value={settings.POLLING_INTERVAL ?? 30}
              onChange={(e) => updateSetting("POLLING_INTERVAL", Number(e.target.value))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Watchers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { key: "GMAIL_WATCHER_ENABLED", label: "Gmail Watcher" },
            { key: "FS_WATCHER_ENABLED", label: "Filesystem Watcher" },
            { key: "WHATSAPP_WATCHER_ENABLED", label: "WhatsApp Watcher" },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between">
              <p className="text-sm font-medium">{item.label}</p>
              <Switch
                checked={!!settings[item.key]}
                onCheckedChange={(v) => updateSetting(item.key, v)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Social Platforms</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { key: "LINKEDIN_ENABLED", label: "LinkedIn" },
            { key: "FACEBOOK_ENABLED", label: "Facebook" },
            { key: "INSTAGRAM_ENABLED", label: "Instagram" },
            { key: "TWITTER_ENABLED", label: "Twitter/X" },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between">
              <p className="text-sm font-medium">{item.label}</p>
              <Switch
                checked={!!settings[item.key]}
                onCheckedChange={(v) => updateSetting(item.key, v)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Odoo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Odoo Enabled</p>
            <Switch
              checked={!!settings.ODOO_ENABLED}
              onCheckedChange={(v) => updateSetting("ODOO_ENABLED", v)}
            />
          </div>
          <Separator />
          <div className="space-y-2">
            <p className="text-sm font-medium">Odoo URL</p>
            <Input
              value={settings.ODOO_URL ?? ""}
              onChange={(e) => updateSetting("ODOO_URL", e.target.value)}
              placeholder="http://localhost:8069"
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Odoo Database</p>
            <Input
              value={settings.ODOO_DB ?? ""}
              onChange={(e) => updateSetting("ODOO_DB", e.target.value)}
              placeholder="odoo"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
