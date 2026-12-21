"use client"

import { useMemo } from "react"
import { format } from "date-fns"
import { FolderKanban, TrendingUp, X } from "lucide-react"
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useTheme } from "@/components/providers/ThemeProvider"
import { formatFocusMinutes, minuteAxisTicks, progressTimeline, type ProgressPoint } from "@/lib/taskProgress"
import type { PomodoroSession } from "@/store/pomodoroStore"
import type { Project } from "@/store/projectStore"
import type { Task } from "@/store/taskStore"

interface TaskProgressDialogProps {
  task: Task
  project: Project | undefined
  sessions: PomodoroSession[]
  onClose: () => void
}

export default function TaskProgressDialog({ task, project, sessions, onClose }: TaskProgressDialogProps) {
  const { theme } = useTheme()
  const isLight = theme === "light"
  const seriesColor = isLight ? "#9333ea" : "#3b82f6"
  const axisColor = isLight ? "#8b729c" : "#71717a"
  const tickColor = isLight ? "#6c537d" : "#a1a1aa"
  const gridStroke = isLight ? "rgba(147, 51, 234, 0.1)" : "rgba(255, 255, 255, 0.06)"

  const completed = task.status === "completed"
  const points = useMemo(
    () => progressTimeline(sessions, task.id, completed ? task.completed_at ?? task.created_at : null),
    [completed, sessions, task.completed_at, task.created_at, task.id],
  )
  const taskSessions = useMemo(
    () => sessions
      .filter((session) => session.task_id === task.id)
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()),
    [sessions, task.id],
  )

  const minutesSpent = taskSessions.reduce((sum, session) => sum + session.duration, 0)
  const estimates = points.filter((point) => point.kind === "estimate")
  const latest = completed ? 100 : estimates.at(-1)?.percent ?? null
  const hasChart = estimates.length > 0 || completed
  const estimate = task.estimated_time && task.estimated_time > 0 ? task.estimated_time : null
  const xAxis = minuteAxisTicks(Math.max(minutesSpent, estimate ?? 0, 1))

  const log = useMemo(() => {
    const rows: { session: PomodoroSession; minutesAfter: number }[] = []
    taskSessions.reduce((running, session) => {
      const minutesAfter = running + session.duration
      if (session.progress_note || session.progress_percent != null) rows.push({ session, minutesAfter })
      return minutesAfter
    }, 0)
    return rows.reverse()
  }, [taskSessions])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-progress-title"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <div className="surface-modal max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 animate-scale-in custom-scrollbar">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="task-progress-title" className="flex items-center gap-2 text-lg font-semibold text-heading">
              <TrendingUp size={18} className="shrink-0 text-muted" />
              <span className="min-w-0 break-words">{task.title}</span>
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
              <FolderKanban size={12} style={{ color: project?.color }} aria-hidden="true" />
              {project?.name ?? "Misc."}
            </p>
          </div>
          <button type="button" aria-label="Close" autoFocus onClick={onClose} className="icon-btn">
            <X size={18} />
          </button>
        </div>

        <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Progress" value={latest == null ? "—" : `${latest}%`} />
          <Stat label="Time spent" value={formatFocusMinutes(minutesSpent)} />
          <Stat label="Estimate" value={estimate ? formatFocusMinutes(estimate) : "—"} />
          <Stat label="Sessions" value={String(taskSessions.length)} />
        </dl>

        <h3 className="text-sm font-semibold text-heading">Progress vs time spent</h3>
        <p className="mb-3 mt-0.5 text-xs text-subtle">
          Each point is an estimate entered after a focus session, placed at total focus time up to then.
        </p>
        {hasChart ? (
          <>
            <div className="h-60 sm:h-64" role="img" aria-label={`Progress of ${task.title} against focus time spent: ${points.map((point) => `${point.percent}% at ${formatFocusMinutes(point.minutes)}`).join(", ")}`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 16, bottom: 4, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis
                    type="number"
                    dataKey="minutes"
                    domain={[0, xAxis.ticks.at(-1) ?? 1]}
                    ticks={xAxis.ticks}
                    tickFormatter={xAxis.format}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                  />
                  <YAxis
                    type="number"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(value: number) => `${value}%`}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                  />
                  {estimate && (
                    <ReferenceLine
                      segment={[{ x: 0, y: 0 }, { x: estimate, y: 100 }]}
                      stroke={axisColor}
                      strokeDasharray="5 5"
                      strokeWidth={1.5}
                    />
                  )}
                  <Tooltip
                    content={<PointTooltip />}
                    cursor={{ stroke: axisColor, strokeDasharray: "3 3" }}
                  />
                  <Line
                    type="linear"
                    dataKey="percent"
                    name="Progress"
                    stroke={seriesColor}
                    strokeWidth={2}
                    dot={{ r: 4, fill: seriesColor, stroke: "var(--surface-solid)", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: seriesColor, stroke: "var(--surface-solid)", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {estimate && (
              <p className="mt-2 flex items-center gap-2 text-xs text-subtle">
                <svg width="22" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="22" y2="3" stroke={axisColor} strokeWidth="1.5" strokeDasharray="5 5" />
                </svg>
                Planned pace: 100% at the {formatFocusMinutes(estimate)} estimate. Points above it are ahead of plan.
              </p>
            )}
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-[var(--surface-border)] p-8 text-center text-xs text-subtle">
            No progress estimates yet. On the Pomodoro tab, click a session for this task and set how far along it is.
          </p>
        )}

        {log.length > 0 && (
          <section className="mt-6 border-t border-[var(--surface-border)] pt-5" aria-labelledby="task-progress-log">
            <h3 id="task-progress-log" className="mb-3 text-sm font-semibold text-heading">Session notes</h3>
            <ol className="space-y-2">
              {log.map(({ session, minutesAfter }) => (
                <li key={session.id} className="surface-inset p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
                    <span>
                      {format(new Date(session.start_time), "MMM d, h:mm a")} · {session.duration} min · {formatFocusMinutes(minutesAfter)} total
                    </span>
                    {session.progress_percent != null && (
                      <span className="rounded-full bg-[var(--color-primary)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--color-primary)]">
                        {session.progress_percent}%
                      </span>
                    )}
                  </div>
                  {session.progress_note && (
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-body">{session.progress_note}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface-inset p-3">
      <dt className="text-[11px] font-medium text-subtle">{label}</dt>
      <dd className="mt-1 text-base font-semibold text-heading tabular-nums">{value}</dd>
    </div>
  )
}

interface PointTooltipProps {
  active?: boolean
  payload?: { payload: ProgressPoint }[]
}

function PointTooltip({ active, payload }: PointTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined
  if (!point) return null
  const title = point.kind === "start" ? "Start" : point.kind === "completed" ? "Completed" : `${point.percent}% done`
  return (
    <div className="surface-modal max-w-xs rounded-xl px-3 py-2 text-xs">
      <p className="font-semibold text-heading">{title}</p>
      <p className="text-muted tabular-nums">
        after {formatFocusMinutes(point.minutes)} of focus
        {point.at ? ` · ${format(new Date(point.at), "MMM d")}` : ""}
      </p>
      {point.note && <p className="mt-1 line-clamp-3 text-body">{point.note}</p>}
    </div>
  )
}
