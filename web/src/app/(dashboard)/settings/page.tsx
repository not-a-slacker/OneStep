"use client"

import { useEffect, useReducer, useState, useSyncExternalStore } from "react"
import { AlertCircle, Bell, Check, Clock, Moon, Palette, Save, Sparkles, Sun, User } from "lucide-react"
import { supabase } from "@/lib/supabase"
import {
  notificationPermission,
  requestNotificationPermission,
  subscribeNotificationPermission,
} from "@/lib/alarm"
import { useTheme } from "@/components/providers/ThemeProvider"
import { useAuthStore, type Profile } from "@/store/authStore"
import { usePomodoroStore } from "@/store/pomodoroStore"

export default function SettingsPage() {
  const { theme, setTheme, animatedBg, setAnimatedBg } = useTheme()
  const { user, profile, setProfile } = useAuthStore()
  const {
    focusDuration,
    shortBreakDuration,
    longBreakDuration,
    updateSettings,
    hydrateTimer,
  } = usePomodoroStore()
  const [username, setUsername] = useState(profile?.username ?? "")
  const [focusMinutes, setFocusMinutes] = useState(Math.round(focusDuration / 60))
  const [shortBreakMinutes, setShortBreakMinutes] = useState(Math.round(shortBreakDuration / 60))
  const [longBreakMinutes, setLongBreakMinutes] = useState(Math.round(longBreakDuration / 60))
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, rerender] = useReducer((count: number) => count + 1, 0)

  const permission = useSyncExternalStore(
    subscribeNotificationPermission,
    notificationPermission,
    () => "unsupported" as const,
  )

  useEffect(() => {
    hydrateTimer()
  }, [hydrateTimer])

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user) return
    setError(null)
    setMessage(null)
    const { data, error: updateError } = await supabase
      .from("profiles")
      .update({ username: username.trim() || null })
      .eq("id", user.id)
      .select()
      .single()
    if (updateError) {
      setError(updateError.message)
      return
    }
    setProfile(data as Profile)
    setMessage("Profile saved.")
  }

  const saveTimer = (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    updateSettings(focusMinutes, shortBreakMinutes, longBreakMinutes)
    setMessage("Timer defaults saved on this device.")
  }

  const enableNotifications = async () => {
    setError(null)
    setMessage(null)
    if (!("Notification" in window)) {
      setError("This browser does not support desktop notifications.")
      return
    }
    await requestNotificationPermission()
    const result = notificationPermission()
    rerender()
    setMessage(result === "granted" ? "Timer notifications enabled." : "Notification permission was not granted.")
  }

  const permissionBadge =
    permission === "granted"
      ? { label: "Enabled", className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25" }
      : permission === "denied"
        ? { label: "Blocked", className: "bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/25" }
        : permission === "default"
          ? { label: "Off", className: "bg-[var(--surface-chip)] text-muted border-[var(--surface-border)]" }
          : { label: "Unsupported", className: "bg-[var(--surface-chip)] text-subtle border-[var(--surface-border)]" }

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-slide-up sm:space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-muted">Customize your appearance, profile, timer defaults, and notifications.</p>
      </header>

      {(message || error) && (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-sm ${
            error
              ? "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-200"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200"
          }`}
        >
          {error ? <AlertCircle size={16} className="shrink-0 text-rose-500" /> : <Check size={16} className="shrink-0 text-emerald-600 dark:text-emerald-400" />}
          <span>{error ?? message}</span>
        </div>
      )}

      {/* Appearance */}
      <section className="surface-card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <Palette size={17} className="text-muted" />
          <div>
            <h2 className="text-base font-semibold text-heading">Appearance</h2>
            <p className="text-xs text-subtle">Switch between minimalist dark mode and soft blush pink &amp; purple light mode.</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all ${
              theme === "light"
                ? "border-[var(--color-primary)] bg-[var(--surface-chip)] ring-1 ring-[var(--color-primary)]/30"
                : "border-[var(--surface-border)] bg-[var(--surface-inset)] hover:border-[var(--surface-border-strong)]"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-pink-400 to-purple-500 text-white shadow-sm">
                <Sun size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-heading">Light</p>
                <p className="text-xs text-subtle">Blush pink &amp; lavender</p>
              </div>
            </div>
            {theme === "light" && <Check size={16} className="text-[var(--color-primary)]" />}
          </button>

          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all ${
              theme === "dark"
                ? "border-[var(--color-primary)] bg-[var(--surface-chip)] ring-1 ring-[var(--color-primary)]/30"
                : "border-[var(--surface-border)] bg-[var(--surface-inset)] hover:border-[var(--surface-border-strong)]"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-100 shadow-sm">
                <Moon size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-heading">Dark</p>
                <p className="text-xs text-subtle">Minimal obsidian</p>
              </div>
            </div>
            {theme === "dark" && <Check size={16} className="text-[var(--color-primary)]" />}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-inset)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Sparkles size={15} className="text-[var(--color-primary)]" />
            <div>
              <p className="text-xs font-medium text-heading">Dynamic background</p>
              <p className="text-[11px] text-subtle">Drifting flowers, shapes, and dots behind the workspace.</p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={animatedBg}
            onClick={() => setAnimatedBg(!animatedBg)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 ${
              animatedBg ? "bg-[var(--color-primary)]" : "bg-[var(--track-bg)]"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                animatedBg ? "translate-x-5" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </section>

      <section className="surface-card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <User size={17} className="text-muted" />
          <div>
            <h2 className="text-base font-semibold text-heading">Profile</h2>
            <p className="text-xs text-subtle">How your account appears across OneStep.</p>
          </div>
        </div>
        <form onSubmit={saveProfile} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Username</span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} className="input-field" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Email</span>
            <input value={user?.email ?? ""} disabled className="input-field opacity-60" />
          </label>
          <div className="pt-1">
            <button type="submit" className="btn-primary">
              <Save size={15} />
              <span>Save profile</span>
            </button>
          </div>
        </form>
      </section>

      <section className="surface-card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <Clock size={17} className="text-muted" />
          <div>
            <h2 className="text-base font-semibold text-heading">Timer defaults</h2>
            <p className="text-xs text-subtle">Saved locally on this device for your Pomodoro timer.</p>
          </div>
        </div>
        <form onSubmit={saveTimer} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <DurationInput label="Focus" value={focusMinutes} onChange={setFocusMinutes} />
            <DurationInput label="Short break" value={shortBreakMinutes} onChange={setShortBreakMinutes} />
            <DurationInput label="Long break" value={longBreakMinutes} onChange={setLongBreakMinutes} />
          </div>
          <div className="pt-1">
            <button type="submit" className="btn-primary">
              <Save size={15} />
              <span>Save timer defaults</span>
            </button>
          </div>
        </form>
      </section>

      <section className="surface-card p-5 sm:p-6">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell size={17} className="text-muted" />
            <div>
              <h2 className="text-base font-semibold text-heading">Timer notifications</h2>
              <p className="text-xs text-subtle">Desktop alerts and audio cues when a focus or break period ends.</p>
            </div>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${permissionBadge.className}`}>
            {permissionBadge.label}
          </span>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-muted">
          Permission is requested from a button click so browsers can reliably display completion notifications. An alarm also plays when a focus or break period ends.
        </p>
        <button type="button" onClick={() => void enableNotifications()} className="btn-secondary">
          Enable notifications
        </button>
      </section>
    </div>
  )
}

function DurationInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label} (min)</span>
      <input
        type="number"
        min="1"
        max="180"
        value={value}
        onChange={(event) => onChange(Number.parseInt(event.target.value, 10) || 1)}
        className="input-field tabular-nums"
      />
    </label>
  )
}
