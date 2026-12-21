"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LogOut, Menu, Moon, Sun } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuthStore } from "@/store/authStore"
import { usePomodoroStore } from "@/store/pomodoroStore"
import { useTheme } from "@/components/providers/ThemeProvider"
import { experienceFromProfile, levelProgress } from "@/lib/gamification"

const ROUTE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/projects": "Projects",
  "/tasks": "Tasks",
  "/pomodoro": "Pomodoro",
  "/habits": "Habits",
  "/analytics": "Analytics",
  "/settings": "Settings",
}

function getRouteTitle(pathname: string) {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname]
  const match = Object.entries(ROUTE_TITLES).find(([route]) => route !== "/" && pathname.startsWith(route))
  return match?.[1] ?? "OneStep"
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "U"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export default function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const profile = useAuthStore((state) => state.profile)
  const isTimerActive = usePomodoroStore((state) => state.isActive)
  const timeRemaining = usePomodoroStore((state) => state.timeRemaining)
  const timerMode = usePomodoroStore((state) => state.mode)

  // XP comes from the server-maintained profile (ROADMAP B-19).
  const experience = experienceFromProfile(profile)
  const progressReady = experience !== null
  const progress = levelProgress(experience?.total ?? 0)
  const level = progress.level
  const displayName = profile?.username?.trim() || "User"
  const initials = getInitials(displayName)
  const progressDescription = experience
    ? `${experience.total} lifetime XP: ${experience.tasks} from tasks, ${experience.focus} from focus, and ${experience.habits} from habits`
    : ""

  const minutes = Math.floor(timeRemaining / 60).toString().padStart(2, "0")
  const seconds = (timeRemaining % 60).toString().padStart(2, "0")
  const showRunningTimer = isTimerActive && pathname !== "/pomodoro"

  return (
    <header className="header-surface sticky top-0 z-30 flex h-14 w-full items-center justify-between gap-3 border-b px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onOpenMenu}
          className="icon-btn -ml-1.5 md:hidden"
        >
          <Menu size={20} />
        </button>
        <span className="truncate text-sm font-medium text-heading">
          {getRouteTitle(pathname)}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5">
        {showRunningTimer && (
          <Link
            href="/pomodoro"
            className="flex items-center gap-2 rounded-full border border-[var(--surface-border-strong)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-heading transition-colors hover:border-[var(--color-primary)]"
            aria-label={`Timer running: ${minutes}:${seconds}. Open Pomodoro`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                timerMode === "focus" ? "bg-[var(--color-primary)]" : "bg-[var(--color-success)]"
              } animate-pulse`}
            />
            <span className="font-mono tabular-nums">{minutes}:{seconds}</span>
          </Link>
        )}

        <div
          className="flex items-center gap-2 rounded-full border border-[var(--surface-border)] bg-[var(--surface)] px-2.5 py-1 sm:px-3"
          title={progressReady ? progressDescription : "Loading player progress"}
          aria-label={progressReady ? progressDescription : "Loading player progress"}
        >
          <span className="text-[11px] font-semibold tracking-wide text-heading tabular-nums">
            {progressReady ? `Lvl ${level}` : "Syncing"}
          </span>
          <div className="progress-track hidden h-1.5 w-16 sm:block">
            <div
              className={`progress-fill ${progressReady ? "" : "animate-pulse"}`}
              style={{ width: progressReady ? `${progress.percentage}%` : "35%" }}
            />
          </div>
          <span className="hidden text-[11px] text-muted tabular-nums md:inline">
            {progressReady ? `${progress.earnedThisLevel}/${progress.neededThisLevel} XP` : "Loading"}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="icon-btn"
        >
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <Link
          href="/settings"
          className="flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-1 transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40"
          aria-label={`${displayName} profile`}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--surface-border-strong)] bg-[var(--surface-chip)] text-xs font-semibold text-heading">
            {initials}
          </div>
          <span className="hidden max-w-[120px] truncate text-sm font-medium text-heading lg:inline">
            {displayName}
          </span>
        </Link>

        <button
          type="button"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => void supabase.auth.signOut()}
          className="icon-btn hover:bg-rose-500/10 hover:text-rose-500"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  )
}
