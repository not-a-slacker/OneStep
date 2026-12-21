"use client"

import { useMemo, useState } from "react"
import { format } from "date-fns"
import { NotebookPen, Trash2, X } from "lucide-react"
import ConfirmDialog from "@/components/ui/ConfirmDialog"
import { progressBefore } from "@/lib/taskProgress"
import { PROGRESS_NOTE_MAX_LENGTH, usePomodoroStore, type PomodoroSession } from "@/store/pomodoroStore"
import type { Project } from "@/store/projectStore"
import type { Task } from "@/store/taskStore"

interface SessionDialogProps {
  session: PomodoroSession
  sessions: PomodoroSession[]
  tasks: Task[]
  projects: Project[]
  onClose: () => void
}

const inputClass = "input-field"

/**
 * Opened from the Pomodoro history. Edits a session's task or project, start
 * time and length, records what it achieved and how far along its task is
 * afterwards (cumulative, so the Tasks page can show the latest estimate),
 * and deletes it.
 *
 * Mount it with a `key` of the session id so its fields reset per session.
 */
export default function SessionDialog({ session, sessions, tasks, projects, onClose }: SessionDialogProps) {
  const updateSession = usePomodoroStore((state) => state.updateSession)
  const deleteSession = usePomodoroStore((state) => state.deleteSession)
  const error = usePomodoroStore((state) => state.error)
  const clearError = usePomodoroStore((state) => state.clearError)
  // The timer is still writing to this session (running or paused).
  const onTimer = usePomodoroStore((state) => state.currentSessionDbId === session.id)

  const [assignment, setAssignment] = useState<"task" | "project">(session.task_id ? "task" : "project")
  const [taskId, setTaskId] = useState(session.task_id ?? "")
  const [projectId, setProjectId] = useState(session.project_id)
  const [startedAt, setStartedAt] = useState(format(new Date(session.start_time), "yyyy-MM-dd'T'HH:mm"))
  const [duration, setDuration] = useState(String(session.duration))
  const [note, setNote] = useState(session.progress_note ?? "")
  const initialPrevious = progressBefore(sessions, session)
  const [hasEstimate, setHasEstimate] = useState(
    Boolean(session.task_id) && (session.progress_percent != null || initialPrevious != null),
  )
  const [percent, setPercent] = useState(session.progress_percent ?? initialPrevious ?? 0)
  const [saving, setSaving] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const selectedTaskId = assignment === "task" && taskId ? taskId : null
  const selectedTask = tasks.find((task) => task.id === selectedTaskId)

  // Open tasks, plus this session's own task if it has since been completed.
  const taskOptions = useMemo(() => tasks
    .filter((task) => task.status !== "completed" || task.id === session.task_id)
    .sort((a, b) => a.title.localeCompare(b.title)), [session.task_id, tasks])
  const projectOptions = useMemo(() => [...projects]
    .sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name)), [projects])

  // The estimate the selected task had before this session's (edited) start.
  const previousPercent = useMemo(() => {
    if (!selectedTaskId) return null
    const start = new Date(startedAt)
    return progressBefore(sessions, {
      ...session,
      task_id: selectedTaskId,
      start_time: Number.isNaN(start.getTime()) ? session.start_time : start.toISOString(),
    })
  }, [selectedTaskId, session, sessions, startedAt])

  const close = () => {
    clearError()
    onClose()
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    const saved = await updateSession(session.id, {
      taskId: selectedTaskId,
      projectId: assignment === "project" ? projectId : null,
      startedAt,
      durationMinutes: Number(duration),
      note,
      percent: selectedTaskId && hasEstimate ? percent : null,
    })
    setSaving(false)
    if (saved) onClose()
  }

  const confirmDelete = async () => {
    setDeleting(true)
    const deleted = await deleteSession(session.id)
    setDeleting(false)
    setConfirmingDelete(false)
    if (deleted) onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-dialog-title"
      onKeyDown={(event) => event.key === "Escape" && !confirmingDelete && close()}
    >
      <div className="surface-modal max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 animate-scale-in custom-scrollbar">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="session-dialog-title" className="flex items-center gap-2 text-lg font-semibold text-heading">
              <NotebookPen size={18} className="text-muted" />
              Focus session
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {session.is_manual ? "Logged by hand" : "Recorded by the timer"}
              {!session.is_manual && session.planned_duration ? ` · ${session.planned_duration} min planned` : ""}
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={close} className="icon-btn">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={save} className="space-y-5">
          <fieldset disabled={onTimer} className="space-y-4">
            <legend className="sr-only">Session details</legend>
            {onTimer && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-100/90">
                The timer is still using this session. You can add a note now; finish or reset the
                timer to change its time or task, or to delete it.
              </p>
            )}
            <div className="segmented-control grid grid-cols-2">
              {([["task", "Task"], ["project", "Project only"]] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAssignment(value)}
                  className={`px-3 py-1.5 text-xs disabled:cursor-not-allowed ${assignment === value ? "segmented-btn-active" : "segmented-btn"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {assignment === "task" ? (
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Task</span>
                <select required value={taskId} onChange={(event) => setTaskId(event.target.value)} className={inputClass}>
                  <option value="">Select a task</option>
                  {taskOptions.map((task) => {
                    const project = projects.find((item) => item.id === task.project_id)
                    return (
                      <option key={task.id} value={task.id}>
                        {task.title} · {project?.name ?? "Misc."}{task.status === "completed" ? " · completed" : ""}
                      </option>
                    )
                  })}
                </select>
              </label>
            ) : (
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Project</span>
                <select required value={projectId} onChange={(event) => setProjectId(event.target.value)} className={inputClass}>
                  {projectOptions.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}{project.status === "completed" ? " · completed" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Started at</span>
                <input
                  required
                  type="datetime-local"
                  max={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                  value={startedAt}
                  onChange={(event) => setStartedAt(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Focus minutes</span>
                <input
                  required
                  type="number"
                  min="0"
                  max="1440"
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">What did you get done?</span>
            <textarea
              rows={3}
              maxLength={PROGRESS_NOTE_MAX_LENGTH}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Drafted the introduction, fixed the failing test…"
              className={inputClass}
            />
            <span className="mt-1 block text-right text-[11px] text-subtle tabular-nums">
              {note.length} / {PROGRESS_NOTE_MAX_LENGTH}
            </span>
          </label>

          {selectedTask ? (
            <fieldset className="surface-inset space-y-3 p-3.5">
              <legend className="sr-only">Task progress</legend>
              <label className="flex items-center gap-2.5 text-xs font-medium text-body">
                <input
                  type="checkbox"
                  checked={hasEstimate}
                  onChange={(event) => setHasEstimate(event.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--color-primary)]"
                />
                <span>Estimate how far along &ldquo;{selectedTask.title}&rdquo; is after this session</span>
              </label>
              {hasEstimate && (
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={percent}
                    onChange={(event) => setPercent(Number(event.target.value))}
                    aria-label="Task progress percentage"
                    className="flex-1 accent-[var(--color-primary)]"
                  />
                  <label className="flex items-center gap-1 text-xs text-body tabular-nums">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={percent}
                      onChange={(event) => {
                        const value = Math.round(Number(event.target.value))
                        setPercent(Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0)
                      }}
                      aria-label="Task progress percentage"
                      className="input-field w-16 px-2 py-1 text-right tabular-nums"
                    />
                    %
                  </label>
                </div>
              )}
              <p className="text-[11px] text-subtle">
                {previousPercent != null ? `Before this session it was at ${previousPercent}%. ` : ""}
                The task&apos;s progress bar shows its most recent estimate.
              </p>
            </fieldset>
          ) : (
            <p className="text-xs text-subtle">Assign a task to estimate its progress.</p>
          )}

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <div className="flex items-center justify-between gap-3 border-t border-[var(--surface-border)] pt-4">
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={onTimer}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-400"
            >
              <Trash2 size={15} aria-hidden="true" />
              Delete
            </button>
            <div className="flex gap-2.5">
              <button type="button" onClick={close} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this focus session?"
        description={
          <>
            The <strong className="text-heading">{session.duration}-minute</strong> session from{" "}
            {format(new Date(session.start_time), "MMM d, h:mm a")} and its progress note will be
            permanently deleted, and the XP it earned is removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete session"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmingDelete(false)}
      />
    </div>
  )
}
