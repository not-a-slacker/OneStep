"use client"

import { BellOff, BellRing, X } from "lucide-react"
import { usePomodoroStore } from "@/store/pomodoroStore"

/**
 * Shown on every dashboard route when a timer period ends, because the alarm
 * keeps ringing for a couple of minutes and has to be stoppable from wherever
 * the user is, not only from /pomodoro.
 */
export default function TimerAlarmBanner() {
  const periodMessage = usePomodoroStore((state) => state.periodMessage)
  const alarmRinging = usePomodoroStore((state) => state.alarmRinging)
  const dismissPeriodMessage = usePomodoroStore((state) => state.dismissPeriodMessage)

  if (!periodMessage) return null

  return (
    <div
      role="alert"
      className="surface-modal fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 border-emerald-500/35 p-3.5 backdrop-blur-xl animate-slide-up md:inset-x-auto md:bottom-6 md:right-6"
    >
      <BellRing size={18} className={`shrink-0 text-emerald-600 dark:text-emerald-400 ${alarmRinging ? "animate-pulse" : ""}`} aria-hidden="true" />
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-heading sm:text-sm">{periodMessage}</p>
      {alarmRinging ? (
        <button
          type="button"
          onClick={dismissPeriodMessage}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
        >
          <BellOff size={14} aria-hidden="true" />
          Stop alarm
        </button>
      ) : (
        <button
          type="button"
          onClick={dismissPeriodMessage}
          aria-label="Dismiss"
          className="icon-btn p-1.5"
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
