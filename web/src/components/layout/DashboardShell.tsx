"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { CheckSquare, Clock, FolderKanban, Home, Target } from "lucide-react"
import Sidebar from "@/components/layout/Sidebar"
import Header from "@/components/layout/Header"
import TimerAlarmBanner from "@/components/timer/TimerAlarmBanner"
import { unlockAlarmOnFirstInteraction } from "@/lib/alarm"
import { usePomodoroStore } from "@/store/pomodoroStore"

const MOBILE_NAV_ITEMS = [
  { label: "Home", icon: Home, href: "/" },
  { label: "Projects", icon: FolderKanban, href: "/projects" },
  { label: "Tasks", icon: CheckSquare, href: "/tasks" },
  { label: "Focus", icon: Clock, href: "/pomodoro" },
  { label: "Habits", icon: Target, href: "/habits" },
]

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const pathname = usePathname()
  const hydrateTimer = usePomodoroStore((state) => state.hydrateTimer)

  // Hydrate at the shell level so a running focus session keeps counting down,
  // finishes, and records its duration on every dashboard route — not only on
  // /pomodoro (ROADMAP B-1).
  useEffect(() => {
    hydrateTimer()
  }, [hydrateTimer])

  // A timer restored after a reload was never started by a click, so audio is
  // still locked; unlock it on the first interaction so its alarm can sound.
  useEffect(() => unlockAlarmOnFirstInteraction(), [])

  return (
    <div className="flex min-h-screen bg-transparent">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm animate-fade-in md:hidden"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col md:pl-60">
        <Header onOpenMenu={() => setSidebarOpen(true)} />
        <main className="flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pt-8 md:pb-12 lg:px-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar for thumb-friendly primary navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="nav-surface fixed inset-x-0 bottom-0 z-30 border-t px-2 py-1.5 md:hidden"
      >
        <ul className="grid grid-cols-5 gap-1">
          {MOBILE_NAV_ITEMS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                    active ? "text-heading" : "text-subtle hover:text-body"
                  }`}
                >
                  <item.icon
                    size={19}
                    strokeWidth={active ? 2.1 : 1.75}
                    className={active ? "text-[var(--color-primary)]" : ""}
                  />
                  <span>{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <TimerAlarmBanner />
    </div>
  )
}
