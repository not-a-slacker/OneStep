"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  FolderKanban,
  Gauge,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { eachDayOfInterval, format, isPast, isToday, subDays } from "date-fns"
import ConfirmDialog from "@/components/ui/ConfirmDialog"
import TaskProgressDialog from "@/components/tasks/TaskProgressDialog"
import { useTheme } from "@/components/providers/ThemeProvider"
import { useTaskStore, type Task } from "@/store/taskStore"
import { useProjectStore, type Project } from "@/store/projectStore"
import { usePomodoroStore } from "@/store/pomodoroStore"
import { latestProgressByTask } from "@/lib/taskProgress"

interface TaskFormState {
  title: string
  deadline: string
  projectId: string
  priority: Task["priority"]
  estimatedTime: string
  notes: string
}

const EMPTY_FORM: TaskFormState = {
  title: "",
  deadline: "",
  projectId: "",
  priority: "medium",
  estimatedTime: "",
  notes: "",
}

export default function TasksPage() {
  const { theme } = useTheme()
  const isLight = theme === "light"

  const tooltipStyle = {
    backgroundColor: isLight ? "#ffffff" : "#141418",
    borderColor: isLight ? "rgba(168, 85, 247, 0.22)" : "rgba(255, 255, 255, 0.1)",
    borderRadius: "12px",
    color: isLight ? "#261630" : "#f4f4f5",
    fontSize: "12px",
  }
  const gridStroke = isLight ? "rgba(147, 51, 234, 0.1)" : "rgba(255, 255, 255, 0.06)"
  const tickFill = isLight ? "#6c537d" : "#71717a"
  const cursorFill = isLight ? "rgba(168, 85, 247, 0.06)" : "rgba(255, 255, 255, 0.03)"
  const primaryBarColor = isLight ? "#9333ea" : "#3b82f6"
  const secondaryBarColor = isLight ? "#ec4899" : "#8b5cf6"
  const meanLineColor = isLight ? "#d97706" : "#f59e0b"

  const {
    tasks,
    loading,
    error,
    fetchTasks,
    addTask,
    updateTaskStatus,
    deleteTask,
    updateTask,
    clearError,
  } = useTaskStore()
  const { projects, fetchProjects, ensureMiscProject } = useProjectStore()
  const { sessions, fetchSessions } = usePomodoroStore()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [form, setForm] = useState<TaskFormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [taskPendingDeletion, setTaskPendingDeletion] = useState<Task | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [progressTaskId, setProgressTaskId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [priorityFilter, setPriorityFilter] = useState<"all" | Task["priority"]>("all")
  const [projectFilter, setProjectFilter] = useState<string>("all")

  const progressTask = tasks.find((task) => task.id === progressTaskId) ?? null

  useEffect(() => {
    void Promise.all([fetchTasks(), fetchProjects(), fetchSessions()])
      .then(async () => {
        const misc = await ensureMiscProject()
        if (misc) setForm((current) => ({ ...current, projectId: current.projectId || misc.id }))
      })
  }, [ensureMiscProject, fetchProjects, fetchSessions, fetchTasks])

  const miscProject = projects.find((project) => project.is_default)

  const actualMinutesByTask = useMemo(() => {
    const result = new Map<string, number>()
    sessions.forEach((session) => {
      if (session.task_id) {
        result.set(session.task_id, (result.get(session.task_id) ?? 0) + session.duration)
      }
    })
    return result
  }, [sessions])

  const progressByTask = useMemo(() => latestProgressByTask(sessions), [sessions])

  const sortedTasks = useMemo(() => {
    const priorityWeight = { high: 3, medium: 2, low: 1 }
    return [...tasks].sort((a, b) => {
      if (a.deadline && b.deadline) {
        const dateDifference = new Date(a.deadline).getTime() - new Date(b.deadline).getTime()
        if (dateDifference !== 0) return dateDifference
      } else if (a.deadline) return -1
      else if (b.deadline) return 1
      return priorityWeight[b.priority] - priorityWeight[a.priority]
    })
  }, [tasks])

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return sortedTasks.filter((task) => {
      if (priorityFilter !== "all" && task.priority !== priorityFilter) return false
      if (projectFilter !== "all" && task.project_id !== projectFilter) return false
      if (query && !task.title.toLowerCase().includes(query) && !(task.notes ?? "").toLowerCase().includes(query)) {
        return false
      }
      return true
    })
  }, [priorityFilter, projectFilter, searchQuery, sortedTasks])

  const pendingTasks = filteredTasks.filter((task) => task.status !== "completed")
  const completedTasks = filteredTasks.filter((task) => task.status === "completed")
  const allCompletedTasks = sortedTasks.filter((task) => task.status === "completed")

  const completedWithDeadline = allCompletedTasks.filter((task) => task.completed_at && task.deadline)
  const completedBeforeDeadline = completedWithDeadline.filter((task) => (
    new Date(task.completed_at as string).getTime() <= new Date(task.deadline as string).getTime()
  ))
  const beforeDeadlineRate = completedWithDeadline.length
    ? Math.round((completedBeforeDeadline.length / completedWithDeadline.length) * 100)
    : 0

  const plannedVsActual = useMemo(() => tasks
    .filter((task) => task.estimated_time || actualMinutesByTask.get(task.id))
    .map((task) => ({
      name: task.title.length > 16 ? `${task.title.slice(0, 16)}…` : task.title,
      planned: task.estimated_time ?? 0,
      actual: actualMinutesByTask.get(task.id) ?? 0,
    }))
    .sort((a, b) => b.actual - a.actual)
    .slice(0, 10), [actualMinutesByTask, tasks])

  const tasksVsTime = useMemo(() => {
    const days = eachDayOfInterval({ start: subDays(new Date(), 13), end: new Date() })
    return days.map((day) => {
      const key = format(day, "yyyy-MM-dd")
      return {
        date: format(day, "MMM d"),
        tasks: tasks.filter((task) => format(new Date(task.created_at), "yyyy-MM-dd") === key).length,
        focusMinutes: sessions
          .filter((session) => format(new Date(session.start_time), "yyyy-MM-dd") === key)
          .reduce((sum, session) => sum + session.duration, 0),
      }
    })
  }, [sessions, tasks])

  const tasksVsTimeMeanFocus = useMemo(() => {
    const total = tasksVsTime.reduce((sum, day) => sum + day.focusMinutes, 0)
    return tasksVsTime.length ? total / tasksVsTime.length : 0
  }, [tasksVsTime])

  const totalActualMinutes = [...actualMinutesByTask.values()].reduce((sum, value) => sum + value, 0)
  const focusedTaskCount = [...actualMinutesByTask.values()].filter((value) => value > 0).length
  const hasActiveFilters = Boolean(searchQuery.trim() || priorityFilter !== "all" || projectFilter !== "all")

  const openCreateModal = () => {
    clearError()
    setEditingTask(null)
    setForm({ ...EMPTY_FORM, projectId: miscProject?.id ?? projects[0]?.id ?? "" })
    setIsModalOpen(true)
  }

  const openEditModal = (task: Task) => {
    clearError()
    setEditingTask(task)
    setForm({
      title: task.title,
      deadline: task.deadline ? format(new Date(task.deadline), "yyyy-MM-dd'T'HH:mm") : "",
      projectId: task.project_id,
      priority: task.priority,
      estimatedTime: task.estimated_time?.toString() ?? "",
      notes: task.notes ?? "",
    })
    setIsModalOpen(true)
  }

  const closeModal = () => {
    if (saving) return
    setIsModalOpen(false)
    setEditingTask(null)
    setForm(EMPTY_FORM)
  }

  const confirmDeleteTask = async () => {
    if (!taskPendingDeletion) return
    setDeleting(true)
    const removed = await deleteTask(taskPendingDeletion.id)
    setDeleting(false)
    if (removed) setTaskPendingDeletion(null)
  }

  const submitTask = async (event: React.FormEvent) => {
    event.preventDefault()
    const resolvedProjectId = form.projectId || miscProject?.id
    if (!resolvedProjectId) return
    setSaving(true)
    const taskData = {
      title: form.title.trim(),
      status: editingTask?.status ?? "pending" as const,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      estimated_time: form.estimatedTime ? Number.parseInt(form.estimatedTime, 10) : null,
      project_id: resolvedProjectId,
      priority: form.priority,
      notes: form.notes.trim() || null,
    }
    const success = editingTask
      ? await updateTask(editingTask.id, taskData)
      : Boolean(await addTask(taskData))
    setSaving(false)
    if (success) closeModal()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-slide-up sm:space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-3xl">Tasks</h1>
          <p className="mt-1 text-sm text-muted">Plan work, compare estimates with focus time, and stay ahead of deadlines.</p>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary w-full sm:w-auto">
          <Plus size={16} />
          <span>New task</span>
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-200">
          <AlertCircle size={16} className="shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="Task statistics">
        <StatCard label="On-time rate" value={`${beforeDeadlineRate}%`} icon={Target} accent="text-emerald-600 dark:text-emerald-400" />
        <StatCard label="Completed" value={String(allCompletedTasks.length)} icon={CheckCircle2} accent="text-purple-600 dark:text-blue-400" />
        <StatCard label="Focused tasks" value={String(focusedTaskCount)} icon={Gauge} accent="text-pink-500 dark:text-violet-400" />
        <StatCard label="Focus logged" value={`${Math.round((totalActualMinutes / 60) * 10) / 10}h`} icon={Clock} accent="text-amber-600 dark:text-amber-400" />
      </section>

      {/* Filter Bar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Filter tasks">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            className="input-field py-2 pl-9 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented-control inline-flex">
            {(["all", "high", "medium", "low"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setPriorityFilter(level)}
                className={`px-2.5 py-1 text-xs capitalize ${
                  priorityFilter === level ? "segmented-btn-active" : "segmented-btn"
                }`}
              >
                {level}
              </button>
            ))}
          </div>
          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(event) => setProjectFilter(event.target.value)}
            className="input-field w-auto py-1.5 text-xs"
          >
            <option value="all">All projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("")
                setPriorityFilter("all")
                setProjectFilter("all")
              }}
              className="btn-ghost px-2.5 py-1.5 text-xs"
            >
              Reset
            </button>
          )}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <TaskColumn
          title="Open"
          count={pendingTasks.length}
          tasks={pendingTasks}
          onOpen={(task) => setProgressTaskId(task.id)}
          projects={projects}
          actualMinutesByTask={actualMinutesByTask}
          progressByTask={progressByTask}
          loading={loading}
          onEdit={openEditModal}
          onToggle={(task) => void updateTaskStatus(task.id, "completed")}
          onDelete={(task) => setTaskPendingDeletion(task)}
        />
        <TaskColumn
          title="Completed"
          count={completedTasks.length}
          tasks={completedTasks}
          onOpen={(task) => setProgressTaskId(task.id)}
          projects={projects}
          actualMinutesByTask={actualMinutesByTask}
          progressByTask={progressByTask}
          loading={loading}
          completed
          onEdit={openEditModal}
          onToggle={(task) => void updateTaskStatus(task.id, "pending")}
          onDelete={(task) => setTaskPendingDeletion(task)}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Estimated vs actual focus time" description="Pomodoro minutes counted as actual task time.">
          {plannedVsActual.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={plannedVsActual} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar dataKey="planned" name="Planned min" fill={primaryBarColor} radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Actual min" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyChart message="Assign estimated time or complete a task Pomodoro to populate this chart." />}
        </ChartCard>

        <ChartCard
          title="Tasks created vs focus time"
          description="Last 14 days of planning volume alongside focused execution."
          meanLabel={tasksVsTimeMeanFocus > 0 ? `Mean focus ${tasksVsTimeMeanFocus.toFixed(1)}m/day` : undefined}
          meanColor={meanLineColor}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={tasksVsTime} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
              <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} allowDecimals={false} />
              <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              {tasksVsTimeMeanFocus > 0 && (
                <ReferenceLine
                  yAxisId="right"
                  y={tasksVsTimeMeanFocus}
                  stroke={meanLineColor}
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  ifOverflow="extendDomain"
                />
              )}
              <Bar yAxisId="left" dataKey="tasks" name="Tasks created" fill={secondaryBarColor} radius={[4, 4, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="focusMinutes" name="Focus min" stroke="#10b981" strokeWidth={2.5} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      {progressTask && (
        <TaskProgressDialog
          task={progressTask}
          project={projects.find((project) => project.id === progressTask.project_id)}
          sessions={sessions}
          onClose={() => setProgressTaskId(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(taskPendingDeletion)}
        title="Delete this task?"
        description={
          <>
            <strong className="text-heading">{taskPendingDeletion?.title}</strong> will be
            permanently deleted. Any focus sessions recorded against it are kept, but they
            will no longer be linked to a task. This cannot be undone.
          </>
        }
        confirmLabel="Delete task"
        busy={deleting}
        onConfirm={() => void confirmDeleteTask()}
        onCancel={() => setTaskPendingDeletion(null)}
      />

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
          onKeyDown={(event) => event.key === "Escape" && closeModal()}
        >
          <div className="surface-modal max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 animate-scale-in custom-scrollbar">
            <div className="mb-5 flex items-center justify-between">
              <h2 id="task-modal-title" className="text-lg font-semibold text-heading">
                {editingTask ? "Edit task" : "New task"}
              </h2>
              <button type="button" aria-label="Close task form" onClick={closeModal} className="icon-btn">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitTask} className="space-y-4">
              <FormField label="Title">
                <input
                  autoFocus
                  required
                  placeholder="What needs to be done?"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  className="input-field"
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Project">
                  <select required value={form.projectId} onChange={(event) => setForm({ ...form, projectId: event.target.value })} className="input-field">
                    {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                  </select>
                </FormField>
                <FormField label="Priority">
                  <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as Task["priority"] })} className="input-field">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Deadline">
                  <input type="datetime-local" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} className="input-field" />
                </FormField>
                <FormField label="Estimated minutes">
                  <input type="number" min="0" placeholder="e.g. 45" value={form.estimatedTime} onChange={(event) => setForm({ ...form, estimatedTime: event.target.value })} className="input-field" />
                </FormField>
              </div>
              <FormField label="Notes">
                <textarea rows={3} placeholder="Optional context or sub-steps…" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className="input-field" />
              </FormField>
              {error && <p className="text-xs text-rose-500">{error}</p>}
              <div className="flex justify-end gap-2.5 border-t border-[var(--surface-border)] pt-4">
                <button type="button" onClick={closeModal} className="btn-ghost">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : editingTask ? "Save changes" : "Create task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

function StatCard({ label, value, icon: Icon, accent }: { label: string; value: string; icon: React.ComponentType<{ size?: number; className?: string }>; accent: string }) {
  return (
    <div className="surface-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted">{label}</p>
        <Icon size={16} className={`shrink-0 ${accent}`} />
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-heading tabular-nums sm:text-3xl">{value}</p>
    </div>
  )
}

function ChartCard({
  title,
  description,
  meanLabel,
  meanColor,
  children,
}: {
  title: string
  description: string
  meanLabel?: string
  meanColor?: string
  children: React.ReactNode
}) {
  return (
    <div className="surface-card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-heading">{title}</h2>
          <p className="mt-0.5 text-xs text-subtle">{description}</p>
        </div>
        {meanLabel && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--surface-border)] bg-[var(--surface-inset)] px-2.5 py-1 text-[11px] font-medium text-muted tabular-nums">
            <svg width="14" height="4" aria-hidden="true">
              <line x1="0" y1="2" x2="14" y2="2" stroke={meanColor ?? "#f59e0b"} strokeWidth="1.75" strokeDasharray="3 2.5" />
            </svg>
            <span>{meanLabel}</span>
          </span>
        )}
      </div>
      <div className="h-64 sm:h-72">{children}</div>
    </div>
  )
}

function EmptyChart({ message }: { message: string }) {
  return <div className="flex h-full items-center justify-center px-6 text-center text-xs text-subtle">{message}</div>
}

interface TaskColumnProps {
  title: string
  count: number
  tasks: Task[]
  projects: Project[]
  actualMinutesByTask: Map<string, number>
  progressByTask: Map<string, number>
  loading: boolean
  completed?: boolean
  onEdit: (task: Task) => void
  onToggle: (task: Task) => void
  onDelete: (task: Task) => void
  onOpen: (task: Task) => void
}

function TaskColumn({ title, count, tasks, projects, actualMinutesByTask, progressByTask, loading, completed, onEdit, onToggle, onDelete, onOpen }: TaskColumnProps) {
  return (
    <div className="surface-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-heading">{title}</h2>
        <span className="chip-muted tabular-nums">{count}</span>
      </div>
      {loading ? (
        <p className="py-6 text-center text-xs text-subtle">Loading tasks…</p>
      ) : tasks.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--surface-border)] p-8 text-center text-xs text-subtle">
          No tasks in this section.
        </p>
      ) : (
        <div className="space-y-2.5">
          {tasks.map((task) => {
            const project = projects.find((item) => item.id === task.project_id)
            const overdue = Boolean(task.deadline && isPast(new Date(task.deadline)) && !isToday(new Date(task.deadline)) && !completed)
            const progress = completed ? undefined : progressByTask.get(task.id)
            const actualMins = actualMinutesByTask.get(task.id) ?? 0

            return (
              <article
                key={task.id}
                className={`group relative rounded-xl border p-3.5 transition-colors hover:border-[var(--surface-border-strong)] ${
                  overdue
                    ? "border-rose-500/30 bg-rose-500/[0.06]"
                    : "border-[var(--surface-border)] bg-[var(--surface-inset)]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    aria-label={completed ? "Reopen task" : "Complete task"}
                    onClick={() => onToggle(task)}
                    className="relative z-10 mt-0.5 shrink-0 text-subtle transition-colors hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    {completed ? <CheckCircle2 size={19} className="text-emerald-600 dark:text-emerald-400" /> : <Circle size={19} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <h3 className={`text-sm font-medium ${completed ? "text-subtle line-through" : "text-heading"}`}>
                      <button
                        type="button"
                        onClick={() => onOpen(task)}
                        aria-label={`Show progress for ${task.title}`}
                        className="text-left after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[var(--color-primary)]/40"
                      >
                        {task.title}
                      </button>
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <FolderKanban size={11} style={{ color: project?.color }} />
                        <span>{project?.name ?? "Misc."}</span>
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                          task.priority === "high"
                            ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                            : task.priority === "medium"
                              ? "bg-amber-500/12 text-amber-700 dark:text-amber-400"
                              : "bg-[var(--surface-chip)] text-muted"
                        }`}
                      >
                        {task.priority}
                      </span>
                      {task.deadline && (
                        <span className={`inline-flex items-center gap-1 tabular-nums ${overdue ? "text-rose-600 dark:text-rose-400" : "text-subtle"}`}>
                          <Calendar size={11} />
                          <span>{format(new Date(task.deadline), "MMM d, h:mm a")}</span>
                        </span>
                      )}
                      {(task.estimated_time || actualMins > 0) && (
                        <span className="inline-flex items-center gap-1 text-subtle tabular-nums">
                          <Clock size={11} />
                          <span>{task.estimated_time ?? 0}m est · {actualMins}m actual</span>
                        </span>
                      )}
                    </div>
                    {progress !== undefined && (
                      <div className="mt-2.5">
                        <div className="mb-1 flex justify-between text-[11px] text-subtle">
                          <span>Progress</span>
                          <span className="font-medium text-body tabular-nums">{progress}%</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`${task.title} progress`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={progress}
                          className="progress-track h-1.5"
                        >
                          <div className="h-full rounded-full bg-[var(--color-primary)] transition-[width]" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="relative z-10 flex shrink-0 gap-0.5">
                    <button
                      type="button"
                      aria-label={`Edit ${task.title}`}
                      onClick={() => onEdit(task)}
                      className="icon-btn p-1.5"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => onDelete(task)}
                      className="icon-btn p-1.5 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
