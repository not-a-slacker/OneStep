"use client"

import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react"
import {
  BellOff,
  BellRing,
  BrainCircuit,
  ChevronDown,
  Coffee,
  History,
  ListTodo,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  X,
} from "lucide-react"
import { format } from "date-fns"
import {
  notificationPermission,
  requestNotificationPermission,
  sendTestNotification,
  subscribeNotificationPermission,
  unlockAlarm,
} from "@/lib/alarm"
import SessionDialog from "@/components/timer/SessionDialog"
import { usePomodoroStore } from "@/store/pomodoroStore"
import { useProjectStore } from "@/store/projectStore"
import { useTaskStore } from "@/store/taskStore"

const HISTORY_PAGE_SIZE = 5

export default function PomodoroPage() {
  const {
    timeRemaining,
    isActive,
    mode,
    sessionsCompleted,
    sessions,
    currentTaskId,
    focusDuration,
    shortBreakDuration,
    longBreakDuration,
    error,
    setMode,
    startTimer,
    pauseTimer,
    resetTimer,
    setTask,
    updateSettings,
    fetchSessions,
    hydrateTimer,
    clearError,
    addManualSession,
  } = usePomodoroStore()
  const { projects, fetchProjects, ensureMiscProject } = useProjectStore()
  const { tasks, fetchTasks } = useTaskStore()

  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const permission = useSyncExternalStore(
    subscribeNotificationPermission,
    notificationPermission,
    () => "unsupported" as const,
  )
  const [, rerender] = useReducer((count: number) => count + 1, 0)
  const [testNotificationResult, setTestNotificationResult] = useState<string | null>(null)
  const [isManualEntryOpen, setIsManualEntryOpen] = useState(false)
  const [manualAssignmentType, setManualAssignmentType] = useState<"task" | "project">("task")
  const [manualTaskId, setManualTaskId] = useState("")
  const [manualProjectId, setManualProjectId] = useState("")
  const [manualDuration, setManualDuration] = useState("25")
  const [manualStartedAt, setManualStartedAt] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"))
  const [focusInput, setFocusInput] = useState("25")
  const [shortInput, setShortInput] = useState("5")
  const [longInput, setLongInput] = useState("15")
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(HISTORY_PAGE_SIZE)
  const [progressSessionId, setProgressSessionId] = useState<string | null>(null)
  const progressSession = sessions.find((session) => session.id === progressSessionId) ?? null

  useEffect(() => {
    hydrateTimer()
    void Promise.all([fetchSessions(), fetchProjects(), fetchTasks()])
      .then(() => ensureMiscProject())
  }, [ensureMiscProject, fetchProjects, fetchSessions, fetchTasks, hydrateTimer])

  const handleStart = async () => {
    clearError()
    await unlockAlarm()
    await requestNotificationPermission()
    rerender()
    await startTimer()
  }

  const enableNotifications = async () => {
    await requestNotificationPermission()
    rerender()
  }

  const testNotification = () => {
    setTestNotificationResult(
      sendTestNotification()
        ? "Sent. If no popup appeared, your operating system is hiding this browser's notifications. On Windows, check Settings → System → Notifications: your browser (Chrome, Brave, Edge…) must be on, and Do not disturb off."
        : "The browser refused to show a notification on this device.",
    )
  }

  const openSettings = () => {
    setFocusInput(String(Math.round(focusDuration / 60)))
    setShortInput(String(Math.round(shortBreakDuration / 60)))
    setLongInput(String(Math.round(longBreakDuration / 60)))
    setIsSettingsOpen(true)
  }

  const saveSettings = (event: React.FormEvent) => {
    event.preventDefault()
    updateSettings(
      Number.parseInt(focusInput, 10) || 25,
      Number.parseInt(shortInput, 10) || 5,
      Number.parseInt(longInput, 10) || 15,
    )
    setIsSettingsOpen(false)
  }

  const openManualEntry = () => {
    clearError()
    setManualAssignmentType(currentTaskId ? "task" : "project")
    setManualTaskId(currentTaskId ?? "")
    setManualProjectId(
      (currentTaskId ? tasks.find((task) => task.id === currentTaskId)?.project_id : null)
      ?? projects.find((project) => project.is_default)?.id
      ?? projects.find((project) => project.status === "active")?.id
      ?? "",
    )
    setManualDuration("25")
    setManualStartedAt(format(new Date(), "yyyy-MM-dd'T'HH:mm"))
    setIsManualEntryOpen(true)
  }

  const saveManualEntry = async (event: React.FormEvent) => {
    event.preventDefault()
    const saved = await addManualSession({
      taskId: manualAssignmentType === "task" ? manualTaskId : null,
      projectId: manualAssignmentType === "project" ? manualProjectId : null,
      durationMinutes: Number(manualDuration),
      startedAt: manualStartedAt,
    })
    if (saved) {
      setIsManualEntryOpen(false)
      setVisibleHistoryCount((count) => Math.max(count, HISTORY_PAGE_SIZE))
    }
  }

  const totalForMode = mode === "focus"
    ? focusDuration
    : mode === "shortBreak"
      ? shortBreakDuration
      : longBreakDuration
  const progress = Math.min(100, Math.max(0, ((totalForMode - timeRemaining) / totalForMode) * 100))
  const visibleSessions = sessions.slice(0, visibleHistoryCount)

  const taskOptions = useMemo(() => tasks
    .filter((task) => task.status !== "completed")
    .sort((a, b) => a.title.localeCompare(b.title)), [tasks])

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`
  }

  const ringRadius = 148
  const circumference = 2 * Math.PI * ringRadius

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-slide-up sm:space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-3xl">Pomodoro</h1>
          <p className="mt-1 text-sm text-muted">Deep focus sessions tied directly to your tasks and projects.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={openManualEntry} className="btn-secondary flex-1 sm:flex-initial">
            <Plus size={15} />
            <span>Add focus time</span>
          </button>
          <button
            type="button"
            aria-label="Open timer settings"
            onClick={openSettings}
            className="btn-secondary px-3"
          >
            <Settings2 size={17} />
          </button>
        </div>
      </header>

      {error && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-200"
        >
          <BellRing size={16} className="shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {permission === "default" && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-100/90"
        >
          <BellOff size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="min-w-0 flex-1">
            Desktop notifications are off, so a finished period only shows in this tab.
            If no prompt appears, allow notifications from the address bar.
          </span>
          <button
            type="button"
            onClick={() => void enableNotifications()}
            className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-600 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300"
          >
            Turn on
          </button>
        </div>
      )}

      {permission === "denied" && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-100/90"
        >
          <BellOff size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Notifications are blocked for this site, so when a period ends you will hear
            the alarm but see nothing outside this tab. Allow notifications from the icon
            at the left of the address bar to be alerted in other tabs and apps.
          </span>
        </div>
      )}

      {/* Main Timer Stage */}
      <section className="surface-card flex flex-col items-center px-4 py-8 sm:p-10">
        <div className="mb-8 w-full max-w-md space-y-3">
          <label className="block">
            <span className="sr-only">Focus task</span>
            <div className="relative">
              <ListTodo className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={16} />
              <select
                className="input-field appearance-none pl-10 pr-9"
                value={currentTaskId ?? ""}
                onChange={(event) => void setTask(event.target.value || null)}
                disabled={isActive}
              >
                <option value="">No task — record under Misc.</option>
                {taskOptions.map((task) => {
                  const project = projects.find((item) => item.id === task.project_id)
                  return (
                    <option key={task.id} value={task.id}>
                      {task.title} · {project?.name ?? "Misc."}
                    </option>
                  )
                })}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-subtle" size={16} />
            </div>
          </label>

          <div className="segmented-control grid grid-cols-3">
            {([
              ["focus", "Focus", BrainCircuit],
              ["shortBreak", "Short break", Coffee],
              ["longBreak", "Long break", Coffee],
            ] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                disabled={isActive}
                className={`flex items-center justify-center gap-1.5 px-2 py-2 text-xs disabled:cursor-not-allowed ${
                  mode === value ? "segmented-btn-active" : "segmented-btn"
                }`}
              >
                <Icon size={13} className="hidden sm:inline" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Minimalist Timer Ring */}
        <div className="relative flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72">
          {isActive && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-4 rounded-full blur-3xl transition-opacity ${
                mode === "focus" ? "bg-[var(--color-primary)]/20" : "bg-emerald-500/20"
              }`}
            />
          )}
          <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 320 320" aria-hidden="true">
            <circle
              cx="160"
              cy="160"
              r={ringRadius}
              stroke="var(--ring-track)"
              strokeWidth="4"
              fill="none"
            />
            <circle
              cx="160"
              cy="160"
              r={ringRadius}
              className={`transition-[stroke-dashoffset] duration-500 ease-linear ${
                mode === "focus" ? "stroke-[var(--color-primary)]" : "stroke-[var(--color-success)]"
              }`}
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress / 100)}
            />
          </svg>
          <div className="z-10 flex flex-col items-center">
            <span className="font-mono text-5xl font-medium tracking-tight text-heading tabular-nums sm:text-6xl">
              {formatTime(timeRemaining)}
            </span>
            <span className="mt-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-subtle">
              {mode === "focus" ? "Focus session" : mode === "shortBreak" ? "Short break" : "Long break"}
            </span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            aria-label={isActive ? "Pause timer" : "Start timer"}
            onClick={() => void (isActive ? pauseTimer() : handleStart())}
            className={`inline-flex h-12 min-w-[144px] items-center justify-center gap-2 rounded-full px-6 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 ${
              isActive
                ? "btn-secondary rounded-full"
                : "btn-primary rounded-full"
            }`}
          >
            {isActive ? <Pause size={17} /> : <Play size={17} className="fill-current" />}
            <span>{isActive ? "Pause" : "Start"}</span>
          </button>
          <button
            type="button"
            aria-label="Reset timer"
            onClick={() => void resetTimer()}
            className="btn-secondary flex h-12 w-12 items-center justify-center rounded-full p-0"
          >
            <RotateCcw size={17} />
          </button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-subtle">
          <span className="tabular-nums">
            Completed today / cycle: <strong className="font-medium text-heading">{sessionsCompleted}</strong>
          </span>
          {permission === "granted" && (
            <>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span className="inline-flex items-center gap-1.5 text-muted">
                <BellRing size={12} className="text-emerald-600 dark:text-emerald-400" />
                <span>Notifications on</span>
                <button
                  type="button"
                  onClick={testNotification}
                  className="ml-1 text-heading underline decoration-current/40 underline-offset-2 transition-opacity hover:opacity-80"
                >
                  Test
                </button>
              </span>
            </>
          )}
        </div>
        {testNotificationResult && (
          <p className="mt-2 max-w-lg text-center text-xs text-subtle">{testNotificationResult}</p>
        )}
      </section>

      {/* Session History */}
      <section aria-labelledby="session-history-heading">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 id="session-history-heading" className="flex items-center gap-2 text-base font-semibold text-heading">
              <History size={16} className="text-muted" />
              <span>Session history</span>
            </h2>
            {sessions.length > 0 && (
              <p className="mt-0.5 text-xs text-subtle">
                Click any session to edit, log notes, or update task progress.
              </p>
            )}
          </div>
          {sessions.length > 0 && (
            <span className="chip-muted tabular-nums">{sessions.length}</span>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="surface-card p-8 text-center">
            <p className="text-sm text-muted">No sessions logged yet.</p>
            <p className="mt-1 text-xs text-subtle">Start the timer or add focus time manually.</p>
          </div>
        ) : (
          <>
            <div className="space-y-2.5">
              {visibleSessions.map((session) => {
                const project = projects.find((item) => item.id === session.project_id)
                const task = tasks.find((item) => item.id === session.task_id)
                return (
                  <button
                    type="button"
                    key={session.id}
                    onClick={() => {
                      clearError()
                      setProgressSessionId(session.id)
                    }}
                    aria-label={`Open the ${session.duration}-minute session on ${format(new Date(session.start_time), "MMM d, h:mm a")}`}
                    className="surface-card-interactive group block w-full p-4 text-left"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="surface-inset flex h-9 w-9 shrink-0 items-center justify-center text-body">
                          <BrainCircuit size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-heading tabular-nums">
                            {session.duration} min
                            {session.planned_duration ? (
                              <span className="font-normal text-subtle"> / {session.planned_duration} min planned</span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-body">{task?.title ?? "Unassigned focus"}</p>
                          <p className="mt-0.5 text-[11px] text-subtle tabular-nums">
                            {format(new Date(session.start_time), "MMM d, yyyy · h:mm a")} – {format(new Date(session.end_time), "h:mm a")}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {session.progress_percent != null && (
                          <span className="rounded-full bg-[var(--color-primary)]/12 px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-primary)] tabular-nums">
                            {session.progress_percent}% done
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--surface-border)] bg-[var(--surface-inset)] px-2.5 py-0.5 text-[11px] font-medium text-body">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: project?.color ?? "#a1a1aa" }}
                          />
                          <span>{project?.name ?? "Misc."}</span>
                        </span>
                      </div>
                    </div>
                    {session.progress_note ? (
                      <p className="mt-3 line-clamp-2 whitespace-pre-line border-t border-[var(--surface-border)] pt-2.5 text-xs leading-relaxed text-muted">
                        {session.progress_note}
                      </p>
                    ) : (
                      <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-subtle transition-colors group-hover:text-body">
                        <NotebookPen size={12} aria-hidden="true" />
                        <span>{session.progress_percent != null ? "Add a note" : "Add progress note"}</span>
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
            {visibleHistoryCount < sessions.length && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleHistoryCount((count) => count + HISTORY_PAGE_SIZE)}
                  className="btn-secondary text-xs"
                >
                  Load 5 more
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {progressSession && (
        <SessionDialog
          key={progressSession.id}
          session={progressSession}
          sessions={sessions}
          tasks={tasks}
          projects={projects}
          onClose={() => setProgressSessionId(null)}
        />
      )}

      {isManualEntryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-focus-title"
          onKeyDown={(event) => event.key === "Escape" && setIsManualEntryOpen(false)}
        >
          <div className="surface-modal w-full max-w-md p-6 animate-scale-in">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="manual-focus-title" className="text-lg font-semibold text-heading">Add focus time</h2>
                <p className="mt-0.5 text-xs text-muted">Record a focus block completed away from the timer.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setIsManualEntryOpen(false)} className="icon-btn">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveManualEntry} className="mt-5 space-y-4">
              <fieldset>
                <legend className="mb-1.5 text-xs font-medium text-muted">Assign focus time to *</legend>
                <div className="segmented-control grid grid-cols-2">
                  {([["task", "Open task"], ["project", "Project"]] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setManualAssignmentType(value)}
                      className={`px-3 py-1.5 text-xs ${
                        manualAssignmentType === value ? "segmented-btn-active" : "segmented-btn"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
              {manualAssignmentType === "task" ? (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Open task *</span>
                  <select required value={manualTaskId} onChange={(event) => setManualTaskId(event.target.value)} className="input-field">
                    <option value="">Select an open task</option>
                    {taskOptions.map((task) => {
                      const project = projects.find((item) => item.id === task.project_id)
                      return <option key={task.id} value={task.id}>{task.title} · {project?.name ?? "Misc."}</option>
                    })}
                  </select>
                </label>
              ) : (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Project *</span>
                  <select required value={manualProjectId} onChange={(event) => setManualProjectId(event.target.value)} className="input-field">
                    <option value="">Select a project</option>
                    {[...projects]
                      .sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name))
                      .map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}{project.status === "completed" ? " · completed" : ""}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Started at *</span>
                  <input
                    required
                    type="datetime-local"
                    max={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                    value={manualStartedAt}
                    onChange={(event) => setManualStartedAt(event.target.value)}
                    className="input-field"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Duration (min) *</span>
                  <input
                    required
                    type="number"
                    min="1"
                    max="1440"
                    value={manualDuration}
                    onChange={(event) => setManualDuration(event.target.value)}
                    className="input-field"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2.5 border-t border-[var(--surface-border)] pt-4">
                <button type="button" onClick={() => setIsManualEntryOpen(false)} className="btn-ghost">Cancel</button>
                <button type="submit" className="btn-primary">Save focus time</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="timer-settings-title"
          onKeyDown={(event) => event.key === "Escape" && setIsSettingsOpen(false)}
        >
          <div className="surface-modal w-full max-w-sm p-6 animate-scale-in">
            <div className="mb-5 flex items-center justify-between">
              <h2 id="timer-settings-title" className="text-lg font-semibold text-heading">Timer settings</h2>
              <button type="button" aria-label="Close" onClick={() => setIsSettingsOpen(false)} className="icon-btn">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveSettings} className="space-y-4">
              {[
                ["Focus time", focusInput, setFocusInput],
                ["Short break", shortInput, setShortInput],
                ["Long break", longInput, setLongInput],
              ].map(([label, value, setter]) => (
                <label key={label as string} className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">{label as string} (minutes)</span>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    required
                    value={value as string}
                    onChange={(event) => (setter as React.Dispatch<React.SetStateAction<string>>)(event.target.value)}
                    className="input-field"
                  />
                </label>
              ))}
              <div className="flex justify-end gap-2.5 border-t border-[var(--surface-border)] pt-4">
                <button type="button" onClick={() => setIsSettingsOpen(false)} className="btn-ghost">Cancel</button>
                <button type="submit" className="btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
