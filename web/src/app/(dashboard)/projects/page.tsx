"use client";

import { useEffect, useState, useMemo } from "react";
import { useProjectStore, type Project } from "@/store/projectStore";
import { useTaskStore, type Task } from "@/store/taskStore";
import { usePomodoroStore, type PomodoroSession } from "@/store/pomodoroStore";
import { useTheme } from "@/components/providers/ThemeProvider";
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  format,
  subDays,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  addMonths,
  subMonths,
  addYears,
  subYears,
} from "date-fns";

const COLOR_PRESETS = [
  "#9333ea",
  "#ec4899",
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#8b5cf6",
];

export default function ProjectsPage() {
  const { projects, loading, error, fetchProjects, ensureMiscProject, addProject, updateProject, deleteProject } = useProjectStore();
  const { tasks, fetchTasks } = useTaskStore();
  const { sessions, fetchSessions } = usePomodoroStore();

  const [isAdding, setIsAdding] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectColor, setNewProjectColor] = useState("#9333ea");
  const [newProjectEndDate, setNewProjectEndDate] = useState("");

  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [heatmapProjectId, setHeatmapProjectId] = useState<string>("");
  const [projectPendingDeletion, setProjectPendingDeletion] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void Promise.all([fetchProjects(), fetchTasks(), fetchSessions()]).then(async () => {
      const misc = await ensureMiscProject();
      setHeatmapProjectId((current) => current || misc?.id || "");
    });
  }, [ensureMiscProject, fetchProjects, fetchTasks, fetchSessions]);

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;

    const created = await addProject(
      newProjectName,
      newProjectColor,
      newProjectEndDate ? new Date(newProjectEndDate).toISOString() : null,
    );
    if (created) {
      setNewProjectName("");
      setNewProjectColor("#9333ea");
      setNewProjectEndDate("");
      setIsAdding(false);
    }
  };

  const activeProjects = projects.filter((p) => p.status === "active");
  const completedProjects = projects.filter((p) => p.status === "completed");
  const resolvedHeatmapProjectId = heatmapProjectId || projects[0]?.id || "";

  const pendingTaskCount = projectPendingDeletion
    ? tasks.filter((t) => t.project_id === projectPendingDeletion.id).length
    : 0;
  const pendingSessionCount = projectPendingDeletion
    ? sessions.filter((s) => s.project_id === projectPendingDeletion.id).length
    : 0;

  const confirmDeleteProject = async () => {
    if (!projectPendingDeletion) return;
    setDeleting(true);
    const removed = await deleteProject(projectPendingDeletion.id);
    setDeleting(false);
    if (removed) setProjectPendingDeletion(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-slide-up sm:space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-3xl">Projects</h1>
          <p className="mt-1 text-sm text-muted">Organize workstreams and track long-term focus.</p>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding((open) => !open)}
          className="btn-primary w-full sm:w-auto"
        >
          <Plus size={16} />
          <span>New project</span>
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-200">
          <AlertCircle size={16} className="shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Add Project Form */}
      {isAdding && (
        <form onSubmit={handleAddProject} className="surface-card p-5 animate-scale-in sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-heading">Create project</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Project name</label>
              <input
                autoFocus
                type="text"
                required
                placeholder="e.g. Research paper, Mobile redesign"
                className="input-field"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Target end date (optional)</label>
              <input
                type="date"
                className="input-field"
                value={newProjectEndDate}
                onChange={(e) => setNewProjectEndDate(e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-2 block text-xs font-medium text-muted">Accent color</label>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-label={`Select color ${preset}`}
                    onClick={() => setNewProjectColor(preset)}
                    className={`h-7 w-7 rounded-full border transition-transform ${
                      newProjectColor.toLowerCase() === preset
                        ? "scale-110 border-heading ring-2 ring-[var(--color-primary)]/40"
                        : "border-black/10 hover:scale-105 dark:border-white/10"
                    }`}
                    style={{ backgroundColor: preset }}
                  />
                ))}
                <label className="ml-1 flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-inset)] px-2.5 py-1 text-xs text-muted hover:text-heading">
                  <span>Custom</span>
                  <input
                    type="color"
                    aria-label="Custom brand color"
                    className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                    value={newProjectColor}
                    onChange={(e) => setNewProjectColor(e.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2.5 border-t border-[var(--surface-border)] pt-4">
            <button type="button" onClick={() => setIsAdding(false)} className="btn-ghost">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create project
            </button>
          </div>
        </form>
      )}

      <ProjectCalendarHeatmap
        projects={projects}
        sessions={sessions}
        selectedProjectId={resolvedHeatmapProjectId}
        onProjectChange={setHeatmapProjectId}
      />

      {loading && projects.length === 0 ? (
        <div className="flex justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--surface-border-strong)] border-t-[var(--color-primary)]" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Active Projects */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold text-heading">
                <FolderKanban size={17} className="text-muted" />
                <span>Active</span>
                <span className="chip-muted tabular-nums">{activeProjects.length}</span>
              </h2>
            </div>
            {activeProjects.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[var(--surface-border)] p-8 text-center text-sm text-subtle">
                No active projects yet.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {activeProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    updateProject={updateProject}
                    onRequestDelete={setProjectPendingDeletion}
                    tasks={tasks.filter((t) => t.project_id === project.id)}
                    sessions={sessions.filter((s) => s.project_id === project.id)}
                    isExpanded={expandedProjectId === project.id}
                    onToggle={() => setExpandedProjectId(expandedProjectId === project.id ? null : project.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Completed Projects */}
          {completedProjects.length > 0 && (
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-muted">
                <CheckCircle2 size={17} className="text-emerald-600 dark:text-emerald-400" />
                <span>Completed</span>
                <span className="chip-muted tabular-nums">{completedProjects.length}</span>
              </h2>
              <div className="grid gap-4 opacity-85 transition-opacity hover:opacity-100 md:grid-cols-2">
                {completedProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    updateProject={updateProject}
                    onRequestDelete={setProjectPendingDeletion}
                    tasks={tasks.filter((t) => t.project_id === project.id)}
                    sessions={sessions.filter((s) => s.project_id === project.id)}
                    isExpanded={expandedProjectId === project.id}
                    onToggle={() => setExpandedProjectId(expandedProjectId === project.id ? null : project.id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(projectPendingDeletion)}
        title="Delete this project?"
        description={
          <>
            <strong className="text-heading">{projectPendingDeletion?.name}</strong> will be
            deleted.
            {pendingTaskCount > 0 || pendingSessionCount > 0 ? (
              <>
                {" "}Its {pendingTaskCount} task{pendingTaskCount === 1 ? "" : "s"} and{" "}
                {pendingSessionCount} focus session{pendingSessionCount === 1 ? "" : "s"} will be
                moved to <strong className="text-heading">Misc.</strong> rather than deleted,
                and those sessions will lose their task link.
              </>
            ) : (
              <> It has no tasks or focus sessions.</>
            )}{" "}
            This cannot be undone.
          </>
        }
        confirmLabel="Delete project"
        busy={deleting}
        onConfirm={() => void confirmDeleteProject()}
        onCancel={() => setProjectPendingDeletion(null)}
      />
    </div>
  );
}

interface ProjectCardProps {
  project: Project;
  updateProject: (id: string, updates: Partial<Project>) => Promise<boolean>;
  onRequestDelete: (project: Project) => void;
  tasks: Task[];
  sessions: PomodoroSession[];
  isExpanded: boolean;
  onToggle: () => void;
}

function ProjectCard({ project, updateProject, onRequestDelete, tasks, sessions, isExpanded, onToggle }: ProjectCardProps) {
  const { theme } = useTheme();
  const tasksCompleted = tasks.filter((task) => task.status === "completed").length;
  const timeSpent = sessions.reduce((total, session) => total + session.duration, 0);
  const completionPct = tasks.length > 0 ? Math.round((tasksCompleted / tasks.length) * 100) : 0;

  const last14Days = Array.from({ length: 14 }).map((_, i) => format(subDays(new Date(), 13 - i), "yyyy-MM-dd"));
  const sessionDates = new Set(sessions.map((session) => format(new Date(session.start_time), "yyyy-MM-dd")));
  const emptyCellColor = theme === "light" ? "rgba(168, 85, 247, 0.1)" : "rgba(255, 255, 255, 0.06)";

  return (
    <div
      className={`surface-card group relative overflow-hidden hover:border-[var(--surface-border-strong)] ${
        isExpanded ? "md:col-span-2" : ""
      }`}
    >
      <div className="h-0.5 w-full" style={{ backgroundColor: project.color, opacity: 0.85 }} />

      <div className="cursor-pointer p-5" onClick={onToggle}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: project.color }}
                aria-hidden="true"
              />
              <h3 className="truncate text-base font-semibold text-heading">{project.name}</h3>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-subtle">
              <span className="flex items-center gap-1">
                <Calendar size={12} />
                <span>Started {format(new Date(project.created_at), "MMM d, yyyy")}</span>
              </span>
              {project.estimated_end_date && (
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400/90">
                  <CalendarDays size={12} />
                  <span>Due {format(new Date(project.estimated_end_date), "MMM d, yyyy")}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {!project.is_default && (
              <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button
                  type="button"
                  title={project.status === "active" ? "Mark completed" : "Mark active"}
                  aria-label={project.status === "active" ? `Mark ${project.name} completed` : `Mark ${project.name} active`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void updateProject(project.id, { status: project.status === "active" ? "completed" : "active" });
                  }}
                  className={`icon-btn ${project.status === "active" ? "hover:text-emerald-600 dark:hover:text-emerald-400" : "text-emerald-600 dark:text-emerald-400"}`}
                >
                  {project.status === "active" ? <Check size={15} /> : <RotateCcw size={15} />}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${project.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestDelete(project);
                  }}
                  className="icon-btn hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )}
            <span className="p-1.5 text-subtle">
              <ChevronDown
                size={16}
                className={`transition-transform duration-200 ${isExpanded ? "rotate-180 text-heading" : ""}`}
              />
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="surface-inset p-3">
            <div className="flex items-center justify-between text-xs text-subtle">
              <span>Tasks</span>
              {tasks.length > 0 && <span className="tabular-nums">{completionPct}%</span>}
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-lg font-semibold text-heading tabular-nums">
              <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400" />
              <span>
                {tasksCompleted} / {tasks.length}
              </span>
            </p>
          </div>
          <div className="surface-inset p-3">
            <p className="text-xs text-subtle">Focus time</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-lg font-semibold text-heading tabular-nums">
              <Clock size={15} className="text-purple-600 dark:text-blue-400" />
              <span>
                {Math.floor(timeSpent / 60)}h {timeSpent % 60}m
              </span>
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-subtle">
            <span>Last 14 days</span>
            <span className="tabular-nums">
              {last14Days.filter((d) => sessionDates.has(d)).length} active days
            </span>
          </div>
          <div className="flex gap-1">
            {last14Days.map((day) => {
              const worked = sessionDates.has(day);
              return (
                <div
                  key={day}
                  title={`${day}${worked ? " · Active" : ""}`}
                  className="h-2.5 flex-1 rounded-sm transition-opacity"
                  style={{
                    backgroundColor: worked ? project.color : emptyCellColor,
                    opacity: worked ? 0.9 : 1,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {isExpanded && (
        <div
          className="border-t border-[var(--surface-border)] bg-[var(--surface-inset)] p-5 animate-fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          <ProjectDetails project={project} tasks={tasks} sessions={sessions} />
        </div>
      )}
    </div>
  );
}

// --- ProjectDetails Subcomponent ---
function ProjectDetails({ project, tasks, sessions }: { project: Project; tasks: Task[]; sessions: PomodoroSession[] }) {
  const [viewMode, setViewMode] = useState<"week" | "month" | "year" | "all">("month");
  const [currentDate, setCurrentDate] = useState(new Date());

  const calendarDays = useMemo(() => {
    let start, end;
    if (viewMode === "week") {
      start = startOfWeek(currentDate);
      end = endOfWeek(currentDate);
    } else if (viewMode === "month") {
      start = startOfWeek(startOfMonth(currentDate));
      end = endOfWeek(endOfMonth(currentDate));
    } else if (viewMode === "year") {
      start = startOfYear(currentDate);
      end = endOfYear(currentDate);
    } else {
      start = new Date(project.created_at);
      end = new Date();
    }
    return eachDayOfInterval({ start, end });
  }, [viewMode, currentDate, project.created_at]);

  const addDaysCustom = (date: Date, amount: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + amount);
    return d;
  };

  const handlePrev = () => {
    if (viewMode === "week") setCurrentDate(subDays(currentDate, 7));
    else if (viewMode === "month") setCurrentDate(subMonths(currentDate, 1));
    else setCurrentDate(subYears(currentDate, 1));
  };

  const handleNext = () => {
    if (viewMode === "week") setCurrentDate(addDaysCustom(currentDate, 7));
    else if (viewMode === "month") setCurrentDate(addMonths(currentDate, 1));
    else setCurrentDate(addYears(currentDate, 1));
  };

  const getLabel = () => {
    if (viewMode === "week") return `Week of ${format(startOfWeek(currentDate), "MMM d, yyyy")}`;
    if (viewMode === "month") return format(currentDate, "MMMM yyyy");
    if (viewMode === "year") return format(currentDate, "yyyy");
    return "All Time";
  };

  const sessionDates = new Set(sessions.map((session) => format(new Date(session.start_time), "yyyy-MM-dd")));

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
            <CalendarDays size={14} />
            <span>Activity heatmap</span>
          </h4>

          <div className="segmented-control inline-flex w-fit items-center gap-1">
            {(["week", "month", "year", "all"] as const).map((mode) => (
              <button
                type="button"
                key={mode}
                onClick={() => {
                  setViewMode(mode);
                  setCurrentDate(new Date());
                }}
                className={`px-2.5 py-1 text-xs capitalize ${
                  viewMode === mode ? "segmented-btn-active" : "segmented-btn"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="mb-3 flex items-center justify-between">
            {viewMode !== "all" ? (
              <>
                <button type="button" onClick={handlePrev} aria-label="Previous period" className="icon-btn p-1.5">
                  <ChevronLeft size={17} />
                </button>
                <span className="text-xs font-semibold text-heading">{getLabel()}</span>
                <button type="button" onClick={handleNext} aria-label="Next period" className="icon-btn p-1.5">
                  <ChevronRight size={17} />
                </button>
              </>
            ) : (
              <span className="mx-auto text-xs font-semibold text-heading">{getLabel()}</span>
            )}
          </div>

          <div
            className={`grid gap-1 ${
              viewMode === "year" || viewMode === "all"
                ? "grid-cols-12 overflow-x-auto no-scrollbar sm:grid-cols-[repeat(26,_minmax(0,_1fr))] lg:grid-cols-[repeat(53,_minmax(0,_1fr))]"
                : "grid-cols-7"
            }`}
          >
            {(viewMode === "week" || viewMode === "month") &&
              ["S", "M", "T", "W", "T", "F", "S"].map((day, i) => (
                <div key={i} className="mb-1 text-center text-[10px] font-medium text-subtle">
                  {day}
                </div>
              ))}

            {calendarDays.map((day) => {
              const dayStr = format(day, "yyyy-MM-dd");
              const isWorked = sessionDates.has(dayStr);
              const isCurrentMonth = viewMode === "month" ? day.getMonth() === currentDate.getMonth() : true;

              if (viewMode === "year" || viewMode === "all") {
                return (
                  <div
                    key={dayStr}
                    title={`${format(day, "MMM d, yyyy")}${isWorked ? " · Worked" : ""}`}
                    className={`h-3 w-3 rounded-[2px] sm:h-3.5 sm:w-3.5 ${isWorked ? "" : "bg-[var(--track-bg)]"}`}
                    style={isWorked ? { backgroundColor: project.color } : {}}
                  />
                );
              }

              return (
                <div
                  key={dayStr}
                  title={`${format(day, "MMM d, yyyy")}${isWorked ? " · Worked" : ""}`}
                  className={`flex aspect-square items-center justify-center rounded-lg border text-xs font-medium tabular-nums ${
                    !isCurrentMonth ? "opacity-25" : ""
                  } ${
                    isWorked
                      ? "font-semibold"
                      : "border-[var(--surface-border)] bg-[var(--surface-inset)] text-subtle"
                  }`}
                  style={
                    isWorked
                      ? { backgroundColor: `${project.color}28`, borderColor: `${project.color}66`, color: project.color }
                      : {}
                  }
                >
                  {format(day, "d")}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div>
        <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <CheckCircle2 size={14} />
          <span>Project tasks ({tasks.length})</span>
        </h4>
        <div className="custom-scrollbar max-h-60 space-y-1.5 overflow-y-auto pr-1">
          {tasks.length === 0 ? (
            <p className="text-xs text-subtle">No tasks assigned to this project yet.</p>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                className={`surface-card flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ${
                  t.status === "completed" ? "opacity-55 line-through" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />
                  <span className="truncate text-sm text-heading">{t.title}</span>
                </div>
                {t.deadline && (
                  <span className="shrink-0 text-xs text-subtle tabular-nums">
                    {format(new Date(t.deadline), "MMM d")}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function ProjectCalendarHeatmap({
  projects,
  sessions,
  selectedProjectId,
  onProjectChange,
}: {
  projects: Project[];
  sessions: PomodoroSession[];
  selectedProjectId: string;
  onProjectChange: (projectId: string) => void;
}) {
  const { theme } = useTheme();
  const selectedProject = projects.find((project) => project.id === selectedProjectId);
  const days = useMemo(() => eachDayOfInterval({ start: subDays(new Date(), 83), end: new Date() }), []);
  const minutesByDate = useMemo(() => {
    const result = new Map<string, number>();
    sessions
      .filter((session) => session.project_id === selectedProjectId)
      .forEach((session) => {
        const key = format(new Date(session.start_time), "yyyy-MM-dd");
        result.set(key, (result.get(key) ?? 0) + session.duration);
      });
    return result;
  }, [selectedProjectId, sessions]);
  const maximum = Math.max(1, ...minutesByDate.values());

  const backgroundFor = (minutes: number) => {
    if (!minutes) return theme === "light" ? "rgba(168, 85, 247, 0.08)" : "rgba(255, 255, 255, 0.04)";
    const color = selectedProject?.color ?? (theme === "light" ? "#9333ea" : "#3b82f6");
    const match = /^#([0-9a-f]{6})$/i.exec(color);
    if (!match) return color;
    const value = Number.parseInt(match[1], 16);
    const red = (value >> 16) & 255;
    const green = (value >> 8) & 255;
    const blue = value & 255;
    const alpha = 0.25 + (minutes / maximum) * 0.75;
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  };

  return (
    <section className="surface-card p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-heading">Focus calendar</h2>
          <p className="mt-0.5 text-xs text-subtle">Focused minutes over the last 12 weeks.</p>
        </div>
        <label className="block sm:min-w-[200px]">
          <span className="sr-only">Select project</span>
          <select
            value={selectedProjectId}
            onChange={(event) => onProjectChange(event.target.value)}
            className="input-field py-2 text-xs"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="custom-scrollbar overflow-x-auto pb-2">
        <div className="grid w-max grid-flow-col grid-rows-7 gap-1.5">
          {days.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const minutes = minutesByDate.get(key) ?? 0;
            return (
              <div
                key={key}
                title={`${format(day, "MMM d, yyyy")}: ${minutes} focused minutes`}
                aria-label={`${format(day, "MMMM d")}: ${minutes} focused minutes`}
                className="h-5 w-5 rounded-[5px] border border-[var(--surface-border)] sm:h-6 sm:w-6"
                style={{ backgroundColor: backgroundFor(minutes) }}
              />
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-subtle">
        <span>Less</span>
        {[0, 0.25, 0.5, 0.75, 1].map((level) => (
          <span
            key={level}
            className="h-2.5 w-2.5 rounded-[3px] border border-[var(--surface-border)]"
            style={{ backgroundColor: backgroundFor(maximum * level) }}
          />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}
