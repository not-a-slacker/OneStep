"use client"

import { useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { BarChart2, CheckSquare, Clock, FolderKanban, Home, Settings, Target, X } from "lucide-react"

interface SidebarProps {
  open: boolean
  onClose: () => void
}

const primaryNavItems = [
  { label: "Dashboard", icon: Home, href: "/" },
  { label: "Projects", icon: FolderKanban, href: "/projects" },
  { label: "Tasks", icon: CheckSquare, href: "/tasks" },
  { label: "Pomodoro", icon: Clock, href: "/pomodoro" },
  { label: "Habits", icon: Target, href: "/habits" },
  { label: "Analytics", icon: BarChart2, href: "/analytics" },
]

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname()

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [open, onClose])

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))

  const linkClass = (active: boolean) =>
    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
      active
        ? "bg-[var(--surface-chip)] text-heading"
        : "text-muted hover:bg-[var(--surface-hover)] hover:text-heading"
    }`

  const settingsActive = isActive("/settings")

  return (
    <aside
      aria-label="Sidebar"
      className={`nav-surface fixed left-0 top-0 z-40 h-screen w-60 border-r transition-transform duration-200 ease-out md:translate-x-0 ${
        open ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="flex h-full flex-col overflow-y-auto px-3 py-5 custom-scrollbar">
        <div className="mb-7 flex items-center justify-between px-2">
          <Link href="/" onClick={onClose} className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-sm">
              <Target size={18} strokeWidth={2.25} />
            </div>
            <span className="text-lg font-semibold tracking-tight text-heading">OneStep</span>
          </Link>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={onClose}
            className="icon-btn md:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1">
          <p className="section-label mb-2 px-3">Workspace</p>
          <ul className="space-y-1">
            {primaryNavItems.map((item) => {
              const active = isActive(item.href)
              return (
                <li key={item.href}>
                  <Link href={item.href} onClick={onClose} className={linkClass(active)}>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-[var(--color-primary)]"
                      />
                    )}
                    <item.icon
                      size={18}
                      strokeWidth={active ? 2 : 1.75}
                      className={active ? "text-[var(--color-primary)]" : "text-subtle transition-colors group-hover:text-body"}
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="mt-6 border-t border-[var(--surface-border)] pt-3">
          <Link href="/settings" onClick={onClose} className={linkClass(settingsActive)}>
            {settingsActive && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-[var(--color-primary)]"
              />
            )}
            <Settings
              size={18}
              strokeWidth={settingsActive ? 2 : 1.75}
              className={settingsActive ? "text-[var(--color-primary)]" : "text-subtle transition-colors group-hover:text-body"}
            />
            <span>Settings</span>
          </Link>
        </div>
      </div>
    </aside>
  )
}
