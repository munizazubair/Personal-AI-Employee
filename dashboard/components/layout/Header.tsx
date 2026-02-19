"use client"

import { usePathname } from "next/navigation"
import { useSession, signOut } from "next-auth/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { LogOut } from "lucide-react"

const pathLabels: Record<string, string> = {
  "/": "Dashboard",
  "/events": "Events",
  "/plans": "Plans",
  "/social": "Social Media",
  "/messages": "Messages",
  "/accounting": "Accounting",
  "/logs": "Logs",
  "/briefings": "Briefings",
  "/settings": "Settings",
}

export function Header() {
  const pathname = usePathname()
  const { data: session } = useSession()
  const basePath = "/" + (pathname.split("/")[1] || "")
  const label = pathLabels[basePath] || "Dashboard"

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold">{label}</h1>
      </div>
      <div className="flex items-center gap-3">
        <Badge variant="outline" className="text-xs">
          System Active
        </Badge>
        {session?.user && (
          <>
            <div className="flex items-center gap-2">
              {session.user.image && (
                <img
                  src={session.user.image}
                  alt=""
                  className="size-7 rounded-full"
                  referrerPolicy="no-referrer"
                />
              )}
              <span className="text-sm font-medium">
                {session.user.name}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => signOut({ callbackUrl: "/auth/signin" })}
              title="Sign out"
            >
              <LogOut className="size-4" />
            </Button>
          </>
        )}
      </div>
    </header>
  )
}
