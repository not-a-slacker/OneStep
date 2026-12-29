"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Activity,
  BarChart3,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  FolderKanban,
  Gauge,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Text,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  eachDayOfInterval,
  endOfDay,
  format,
  getDay,
  isAfter,
  isWithinInterval,
  parseISO,
  startOfDay,
  subDays,
} from "date-fns"
import { useTheme } from "@/components/providers/ThemeProvider"
import { useTaskStore } from "@/store/taskStore"
import { usePomodoroStore } from "@/store/pomodoroStore"
import { useHabitStore } from "@/store/habitStore"
import { useProjectStore } from "@/store/projectStore"

const TABS = ["Overview", "Projects", "Tasks", "Habits"] as const
type Tab = typeof TABS[number]
type RangePreset = "weekly" | "monthly" | "yearly" | "allTime" | "custom"

const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "weekly", label: "7D" },
  { value: "monthly", label: "30D" },
  { value: "yearly", label: "1Y" },
  { value: "allTime", label: "All" },
  { value: "custom", label: "Custom" },
]

const PROJECT_CHART_COLORS = [
  "#9333ea",
  "#ec4899",
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#84cc16",
  "#f97316",
  "#6366f1",
]

export default function AnalyticsPage() {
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
  const tickLabelFill = isLight ? "#4c355d" : "#a1a1aa"
  const cursorFill = isLight ? "rgba(168, 85, 247, 0.06)" : "rgba(255, 255, 255, 0.03)"
  const primarySeries = isLight ? "#9333ea" : "#3b82f6"
  const secondarySeries = isLight ? "#ec4899" : "#8b5cf6"
  const meanLineColor = isLight ? "#d97706" : "#f59e0b"

  const [activeTab, setActiveTab] = useState<Tab>("Overview")
  const [rangePreset, setRangePreset] = useState<RangePreset>("weekly")
  const [startDate, setStartDate] = useState(format(subDays(new Date(), 6), "yyyy-MM-dd"))
  const [endDate, setEndDate] = useState(format(new Date(), "yyyy-MM-dd"))
  const { tasks, fetchTasks } = useTaskStore()
  const { sessions, fetchSessions } = usePomodoroStore()
  const { habits, logs, fetchHabits } = useHabitStore()
  const { projects, fetchProjects } = useProjectStore()

  useEffect(() => {
    void Promise.all([fetchTasks(), fetchSessions(), fetchHabits(), fetchProjects()])
  }, [fetchHabits, fetchProjects, fetchSessions, fetchTasks])

  const earliestActivityDate = useMemo(() => {
    const timestamps = [
      ...sessions.map((session) => session.start_time),
      ...tasks.flatMap((task) => [task.created_at, task.completed_at].filter((value): value is string => Boolean(value))),
      ...projects.map((project) => project.created_at),
      ...habits.map((habit) => habit.created_at),
      ...Object.values(logs).flat().map((log) => log.completed_at),
    ]
      .map((value) => new Date(value))
      .filter((value) => !Number.isNaN(value.getTime()))

    if (!timestamps.length) return new Date()
    return new Date(Math.min(...timestamps.map((value) => value.getTime())))
  }, [habits, logs, projects, sessions, tasks])

  const applyRangePreset = (preset: RangePreset) => {
    setRangePreset(preset)
    if (preset === "custom") return

    const today = new Date()
    const presetStart = preset === "weekly"
      ? subDays(today, 6)
      : preset === "monthly"
        ? subDays(today, 29)
        : preset === "yearly"
          ? subDays(today, 364)
          : earliestActivityDate
    setStartDate(format(presetStart, "yyyy-MM-dd"))
    setEndDate(format(today, "yyyy-MM-dd"))
  }

  const effectiveStartDate = rangePreset === "allTime"
    ? format(earliestActivityDate, "yyyy-MM-dd")
    : startDate

  const interval = useMemo(() => {
    const start = startOfDay(new Date(effectiveStartDate))
    const end = endOfDay(new Date(endDate))
    return isAfter(start, end)
      ? { start: startOfDay(subDays(new Date(), 30)), end: endOfDay(new Date()) }
      : { start, end }
  }, [effectiveStartDate, endDate])

  const days = useMemo(() => eachDayOfInterval(interval), [interval])
  const filteredSessions = useMemo(() => sessions.filter((session) => (
    isWithinInterval(new Date(session.start_time), interval)
  )), [interval, sessions])
  const filteredLogs = useMemo(() => Object.values(logs).flat().filter((log) => (
    isWithinInterval(parseISO(log.completed_at), interval)
  )), [interval, logs])
  const filteredTasks = useMemo(() => tasks.filter((task) => {
    const referenceDate = task.completed_at ?? task.created_at
    return isWithinInterval(new Date(referenceDate), interval)
  }), [interval, tasks])

  const focusDaily = useMemo(() => days.map((day) => {
    const key = format(day, "yyyy-MM-dd")
    const daySessions = filteredSessions.filter((session) => (
      format(new Date(session.start_time), "yyyy-MM-dd") === key
    ))
    return {
      key,
      date: format(day, "MMM d"),
      focusMinutes: daySessions.reduce((sum, session) => sum + session.duration, 0),
      sessions: daySessions.length,
    }
  }), [days, filteredSessions])

  const focusStats = useMemo(() => {
    const values = focusDaily.map((day) => day.focusMinutes)
    const total = values.reduce((sum, value) => sum + value, 0)
    const average = values.length ? total / values.length : 0
    const variance = values.length
      ? values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length
      : 0
    const most = focusDaily.reduce((best, day) => day.focusMinutes > best.focusMinutes ? day : best, focusDaily[0] ?? { date: "—", focusMinutes: 0 })
    const least = focusDaily.reduce((lowest, day) => day.focusMinutes < lowest.focusMinutes ? day : lowest, focusDaily[0] ?? { date: "—", focusMinutes: 0 })
    return { total, average, standardDeviation: Math.sqrt(variance), most, least }
  }, [focusDaily])

  const hourlyDistribution = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour: `${hour}:00`, sessions: 0, minutes: 0 }))
    filteredSessions.forEach((session) => {
      const hour = new Date(session.start_time).getHours()
      hours[hour].sessions += 1
      hours[hour].minutes += session.duration
    })
    return hours
  }, [filteredSessions])

  const sessionDurationDistribution = useMemo(() => {
    const buckets = [
      { range: "< 15m", count: 0 },
      { range: "15–29m", count: 0 },
      { range: "30–44m", count: 0 },
      { range: "45–59m", count: 0 },
      { range: "60m+", count: 0 },
    ]
    filteredSessions.forEach((session) => {
      const index = session.duration < 15 ? 0 : session.duration < 30 ? 1 : session.duration < 45 ? 2 : session.duration < 60 ? 3 : 4
      buckets[index].count += 1
    })
    return buckets
  }, [filteredSessions])

  const projectTotals = useMemo(() => projects.map((project, projectIndex) => {
    const projectSessions = filteredSessions.filter((session) => session.project_id === project.id)
    const projectTasks = filteredTasks.filter((task) => task.project_id === project.id)
    return {
      id: project.id,
      name: project.name,
      color: PROJECT_CHART_COLORS[projectIndex] ?? `hsl(${Math.round(projectIndex * 137.508) % 360} 70% 55%)`,
      minutes: projectSessions.reduce((sum, session) => sum + session.duration, 0),
      sessions: projectSessions.length,
      completedTasks: projectTasks.filter((task) => task.status === "completed").length,
      totalTasks: projectTasks.length,
      plannedMinutes: projectTasks.reduce((sum, task) => sum + (task.estimated_time ?? 0), 0),
    }
  }).sort((a, b) => b.minutes - a.minutes), [filteredSessions, filteredTasks, projects])

  const projectPlanComparison = useMemo(() => [
    projectTotals.reduce<Record<string, string | number>>((point, project) => ({ ...point, [project.id]: project.plannedMinutes }), { metric: "Planned" }),
    projectTotals.reduce<Record<string, string | number>>((point, project) => ({ ...point, [project.id]: project.minutes }), { metric: "Actual" }),
  ], [projectTotals])

  const projectTaskComparison = useMemo(() => [
    projectTotals.reduce<Record<string, string | number>>((point, project) => ({ ...point, [project.id]: project.completedTasks }), { metric: "Completed" }),
    projectTotals.reduce<Record<string, string | number>>((point, project) => ({ ...point, [project.id]: project.totalTasks }), { metric: "Total" }),
  ], [projectTotals])

  const projectTimeline = useMemo(() => days.map((day) => {
    const key = format(day, "yyyy-MM-dd")
    const point: Record<string, string | number> = { date: format(day, "MMM d") }
    projects.forEach((project) => {
      point[project.id] = filteredSessions
        .filter((session) => session.project_id === project.id && format(new Date(session.start_time), "yyyy-MM-dd") === key)
        .reduce((sum, session) => sum + session.duration, 0)
    })
    return point
  }), [days, filteredSessions, projects])

  const completedTasks = filteredTasks.filter((task) => task.status === "completed")
  const tasksWithDeadlines = completedTasks.filter((task) => task.deadline && task.completed_at)
  const earlyTasks = tasksWithDeadlines.filter((task) => (
    new Date(task.completed_at as string).getTime() <= new Date(task.deadline as string).getTime()
  ))
  const beforeDeadlineRate = tasksWithDeadlines.length
    ? Math.round((earlyTasks.length / tasksWithDeadlines.length) * 100)
    : 0

  const actualMinutesByTask = useMemo(() => {
    const result = new Map<string, number>()
    filteredSessions.forEach((session) => {
      if (session.task_id) result.set(session.task_id, (result.get(session.task_id) ?? 0) + session.duration)
    })
    return result
  }, [filteredSessions])

  const taskEstimateComparison = useMemo(() => filteredTasks
    .filter((task) => task.estimated_time || actualMinutesByTask.get(task.id))
    .map((task) => ({
      name: task.title.length > 16 ? `${task.title.slice(0, 16)}…` : task.title,
      planned: task.estimated_time ?? 0,
      actual: actualMinutesByTask.get(task.id) ?? 0,
    }))
    .sort((a, b) => b.actual - a.actual)
    .slice(0, 12), [actualMinutesByTask, filteredTasks])

  const taskTimeline = useMemo(() => days.map((day) => {
    const key = format(day, "yyyy-MM-dd")
    return {
      date: format(day, "MMM d"),
      created: filteredTasks.filter((task) => format(new Date(task.created_at), "yyyy-MM-dd") === key).length,
      completed: filteredTasks.filter((task) => task.completed_at && format(new Date(task.completed_at), "yyyy-MM-dd") === key).length,
      focusMinutes: filteredSessions
        .filter((session) => format(new Date(session.start_time), "yyyy-MM-dd") === key)
        .reduce((sum, session) => sum + session.duration, 0),
    }
  }), [days, filteredSessions, filteredTasks])

  const taskDayOfWeek = useMemo(() => {
    const values = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((name) => ({ name, completed: 0 }))
    completedTasks.forEach((task) => {
      if (task.completed_at) values[getDay(new Date(task.completed_at))].completed += 1
    })
    return values
  }, [completedTasks])

  const taskWeekdayMean = useMemo(() => {
    const total = taskDayOfWeek.reduce((sum, item) => sum + item.completed, 0)
    return taskDayOfWeek.length ? total / taskDayOfWeek.length : 0
  }, [taskDayOfWeek])

  const habitDaily = useMemo(() => days.map((day) => {
    const key = format(day, "yyyy-MM-dd")
    return {
      key,
      date: format(day, "MMM d"),
      checkIns: filteredLogs.filter((log) => log.completed_at === key).length,
    }
  }), [days, filteredLogs])

  const habitStats = useMemo(() => {
    const values = habitDaily.map((day) => day.checkIns)
    const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    const median = !sorted.length ? 0 : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
    const variance = values.length ? values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length : 0
    return { mean, median, standardDeviation: Math.sqrt(variance) }
  }, [habitDaily])

  const habitRates = useMemo(() => habits.map((habit) => {
    const count = filteredLogs.filter((log) => log.habit_id === habit.id).length
    const expected = habit.frequency === "daily"
      ? days.length
      : Math.max(1, Math.ceil(days.length / 7) * habit.target_days_per_week)
    return {
      name: habit.name,
      checkIns: count,
      rate: Math.min(100, Math.round((count / expected) * 100)),
    }
  }).sort((a, b) => b.rate - a.rate), [days.length, filteredLogs, habits])

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-slide-up sm:space-y-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-3xl">Analytics</h1>
          <p className="mt-1 text-sm text-muted">Patterns across your focus time, projects, tasks, and habits.</p>
        </div>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <div className="segmented-control inline-flex flex-wrap gap-1">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => applyRangePreset(preset.value)}
                className={`px-3 py-1.5 text-xs ${
                  rangePreset === preset.value ? "segmented-btn-active" : "segmented-btn"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          {rangePreset === "custom" && (
            <div className="surface-card flex flex-wrap items-center gap-2 rounded-xl px-3 py-2">
              <CalendarIcon size={14} className="text-subtle" />
              <input
                aria-label="Analytics start date"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="bg-transparent text-xs font-medium text-heading focus:outline-none"
              />
              <span className="text-xs text-subtle">to</span>
              <input
                aria-label="Analytics end date"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="bg-transparent text-xs font-medium text-heading focus:outline-none"
              />
            </div>
          )}
        </div>
      </header>

      <nav
        className="segmented-control grid grid-cols-2 sm:inline-grid sm:grid-cols-4"
        aria-label="Analytics sections"
      >
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-xs sm:px-5 sm:text-sm ${
              activeTab === tab ? "segmented-btn-active" : "segmented-btn"
            }`}
          >
            {tab}
          </button>
        ))}
      </nav>

      {activeTab === "Overview" && (
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
            <StatCard label="Total focus" value={`${Math.round((focusStats.total / 60) * 10) / 10}h`} icon={Clock} />
            <StatCard label="Daily average" value={`${focusStats.average.toFixed(1)}m`} icon={TrendingUp} />
            <StatCard label="Std. deviation" value={`${focusStats.standardDeviation.toFixed(1)}m`} icon={Activity} />
            <StatCard label="Peak day" value={`${focusStats.most.date} · ${focusStats.most.focusMinutes}m`} icon={Zap} />
            <StatCard label="Lowest day" value={`${focusStats.least.date} · ${focusStats.least.focusMinutes}m`} icon={Gauge} />
          </section>
          <ChartGrid>
            <ChartCard
              title="Focus time over time"
              description="Daily focused minutes in the selected period."
              meanLabel={focusStats.average > 0 ? `Mean ${focusStats.average.toFixed(1)}m/day` : undefined}
              meanColor={meanLineColor}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={focusDaily} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="focusGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={primarySeries} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={primarySeries} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  {focusStats.average > 0 && (
                    <ReferenceLine
                      y={focusStats.average}
                      stroke={meanLineColor}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      ifOverflow="extendDomain"
                    />
                  )}
                  <Area type="monotone" dataKey="focusMinutes" name="Focus minutes" stroke={primarySeries} strokeWidth={2.5} fill="url(#focusGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Hourly distribution" description="When sessions start and total minutes per hour.">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={hourlyDistribution} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 10 }} />
                  <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} allowDecimals={false} />
                  <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  <Bar yAxisId="left" dataKey="sessions" name="Sessions" fill={secondarySeries} radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="minutes" name="Minutes" stroke="#10b981" strokeWidth={2.5} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Session length distribution" description="Short bursts vs sustained deep-work blocks.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sessionDurationDistribution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="range" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  <Bar dataKey="count" name="Sessions" fill="#10b981" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </ChartGrid>
        </div>
      )}

      {activeTab === "Projects" && (
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Active projects" value={String(projects.filter((project) => project.status === "active").length)} icon={FolderKanban} />
            <StatCard label="Project focus" value={`${Math.round((filteredSessions.reduce((sum, session) => sum + session.duration, 0) / 60) * 10) / 10}h`} icon={Clock} />
            <StatCard label="Tasks completed" value={String(completedTasks.length)} icon={CheckCircle2} />
            <StatCard label="Top project" value={projectTotals[0]?.name ?? "—"} icon={Target} />
          </section>
          <ChartGrid>
            <ChartCard title="Project time over time" description="Daily focus minutes for each project.">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={projectTimeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  {projectTotals.map((project) => (
                    <Line key={project.id} type="monotone" dataKey={project.id} name={project.name} stroke={project.color} strokeWidth={2} dot={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Total focus by project" description="Compare attention across projects.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectTotals} layout="vertical" margin={{ left: 10, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={90} axisLine={false} tickLine={false} tick={{ fill: tickLabelFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  <Bar dataKey="minutes" name="Focus minutes" radius={[0, 5, 5, 0]}>
                    {projectTotals.map((project) => <Cell key={project.id} fill={project.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Planned vs actual project time" description="Task estimates compared with task-linked focus minutes.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectPlanComparison} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="metric" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  {projectTotals.map((project) => <Bar key={project.id} dataKey={project.id} name={project.name} fill={project.color} radius={[4, 4, 0, 0]} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Tasks completed by project" description="Completed work alongside total project workload.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectTaskComparison} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="metric" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  {projectTotals.map((project) => <Bar key={project.id} dataKey={project.id} name={project.name} fill={project.color} radius={[4, 4, 0, 0]} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </ChartGrid>
        </div>
      )}

      {activeTab === "Tasks" && (
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Before deadline" value={`${beforeDeadlineRate}%`} icon={Target} />
            <StatCard label="Completed" value={String(completedTasks.length)} icon={CheckCircle2} />
            <StatCard label="Open" value={String(filteredTasks.filter((task) => task.status !== "completed").length)} icon={BarChart3} />
            <StatCard label="Task-linked focus" value={`${[...actualMinutesByTask.values()].reduce((sum, value) => sum + value, 0)}m`} icon={Clock} />
          </section>
          <ChartGrid>
            <ChartCard title="Estimated vs actual task time" description="Actual time is the sum of task-linked Pomodoros.">
              {taskEstimateComparison.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={taskEstimateComparison} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 10 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                    <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                    <Bar dataKey="planned" name="Planned min" fill={primarySeries} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" name="Actual min" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <EmptyChart message="Task estimates and task-linked Pomodoros will appear here." />}
            </ChartCard>
            <ChartCard
              title="Task volume vs focus time"
              description="Created and completed tasks compared with daily focus."
              meanLabel={focusStats.average > 0 ? `Mean focus ${focusStats.average.toFixed(1)}m/day` : undefined}
              meanColor={meanLineColor}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={taskTimeline} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 10 }} />
                  <YAxis yAxisId="tasks" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis yAxisId="time" orientation="right" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  {focusStats.average > 0 && (
                    <ReferenceLine
                      yAxisId="time"
                      y={focusStats.average}
                      stroke={meanLineColor}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      ifOverflow="extendDomain"
                    />
                  )}
                  <Bar yAxisId="tasks" dataKey="created" name="Created" fill={secondarySeries} radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="tasks" dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="time" type="monotone" dataKey="focusMinutes" name="Focus min" stroke={primarySeries} strokeWidth={2.5} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard
              title="Completion by weekday"
              description="Based on actual completion timestamps."
              meanLabel={taskWeekdayMean > 0 ? `Mean ${taskWeekdayMean.toFixed(1)}/day` : undefined}
              meanColor={meanLineColor}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={taskDayOfWeek} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                  {taskWeekdayMean > 0 && (
                    <ReferenceLine
                      y={taskWeekdayMean}
                      stroke={meanLineColor}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      ifOverflow="extendDomain"
                    />
                  )}
                  <Bar dataKey="completed" name="Completed tasks" fill={primarySeries} radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </ChartGrid>
        </div>
      )}

      {activeTab === "Habits" && (
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Check-ins" value={String(filteredLogs.length)} icon={CheckCircle2} />
            <StatCard label="Daily mean" value={habitStats.mean.toFixed(2)} icon={Activity} />
            <StatCard label="Daily median" value={habitStats.median.toFixed(1)} icon={Target} />
            <StatCard label="Std. deviation" value={habitStats.standardDeviation.toFixed(2)} icon={Zap} />
          </section>
          <ChartGrid>
            <ChartCard title="Habit consistency heatmap" description="Rich cells represent more check-ins.">
              <div className="custom-scrollbar flex h-full content-start flex-wrap gap-1.5 overflow-y-auto pr-1">
                {habitDaily.map((day) => {
                  const activeBg = isLight
                    ? `rgba(147, 51, 234, ${Math.min(0.85, 0.16 + day.checkIns * 0.14)})`
                    : `rgba(16, 185, 129, ${Math.min(0.85, 0.2 + day.checkIns * 0.14)})`
                  const emptyBg = isLight ? "rgba(168, 85, 247, 0.05)" : "rgba(255, 255, 255, 0.02)"
                  return (
                    <div
                      key={day.key}
                      title={`${day.date}: ${day.checkIns} check-ins`}
                      className="flex h-11 w-11 flex-col items-center justify-center rounded-xl border border-[var(--surface-border)] tabular-nums"
                      style={{ backgroundColor: day.checkIns ? activeBg : emptyBg }}
                    >
                      <span className={`text-[9px] ${day.checkIns && isLight && day.checkIns >= 3 ? "text-white/85" : "text-subtle"}`}>
                        {day.date}
                      </span>
                      <span className={`text-xs font-semibold ${day.checkIns && isLight && day.checkIns >= 3 ? "text-white" : "text-heading"}`}>
                        {day.checkIns}
                      </span>
                    </div>
                  )
                })}
              </div>
            </ChartCard>
            <ChartCard title="Completion rate by habit" description="Check-ins vs expected frequency in the selected period.">
              {habitRates.length ? (
                <div className="custom-scrollbar h-full overflow-y-auto pr-1">
                  <ResponsiveContainer width="100%" height={Math.max(260, habitRates.length * 48)}>
                    <BarChart data={habitRates} layout="vertical" margin={{ left: 4, right: 12 }} barCategoryGap={10}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={130} interval={0} axisLine={false} tickLine={false} tick={<HabitNameTick fill={tickLabelFill} />} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: cursorFill }} />
                      <Bar dataKey="rate" name="Completion rate %" fill="#10b981" radius={[0, 5, 5, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <EmptyChart message="Create and check in a habit to populate this chart." />}
            </ChartCard>
            <ChartCard
              title="Habit check-ins over time"
              description="Daily check-in volume across all active habits."
              meanLabel={habitStats.mean > 0 ? `Mean ${habitStats.mean.toFixed(2)}/day` : undefined}
              meanColor={meanLineColor}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={habitDaily} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="habitGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={secondarySeries} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={secondarySeries} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 10 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  {habitStats.mean > 0 && (
                    <ReferenceLine
                      y={habitStats.mean}
                      stroke={meanLineColor}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      ifOverflow="extendDomain"
                    />
                  )}
                  <Area type="monotone" dataKey="checkIns" name="Check-ins" stroke={secondarySeries} strokeWidth={2.5} fill="url(#habitGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </ChartGrid>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ size?: number; className?: string }> }) {
  return (
    <div className="surface-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted">{label}</p>
        <Icon size={15} className="shrink-0 text-subtle" />
      </div>
      <p className="mt-2.5 truncate text-xl font-semibold tracking-tight text-heading tabular-nums sm:text-2xl">{value}</p>
    </div>
  )
}

function ChartGrid({ children }: { children: React.ReactNode }) {
  return <section className="grid gap-5 xl:grid-cols-2">{children}</section>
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

function HabitNameTick({ x = 0, y = 0, payload, fill = "#a1a1aa" }: { x?: number; y?: number; payload?: { value: string }; fill?: string }) {
  return (
    <Text x={x - 8} y={y} width={120} textAnchor="end" verticalAnchor="middle" fill={fill} fontSize={11}>
      {payload?.value ?? ""}
    </Text>
  )
}
