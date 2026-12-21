"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  LockKeyhole,
  Medal,
  Play,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { useTaskStore } from "@/store/taskStore";
import { usePomodoroStore } from "@/store/pomodoroStore";
import { useHabitStore } from "@/store/habitStore";
import { useAuthStore } from "@/store/authStore";
import { format, isToday, isPast } from "date-fns";
import { experienceFromProfile, levelProgress, summarizeActivity } from "@/lib/gamification";

export default function Home() {
  const { tasks, fetchTasks, updateTaskStatus } = useTaskStore();
  const { sessions, fetchSessions } = usePomodoroStore();
  const { habits, logs, fetchHabits, toggleHabitCheckIn } = useHabitStore();
  const profile = useAuthStore((state) => state.profile);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);

  useEffect(() => {
    fetchTasks();
    fetchSessions();
    fetchHabits();
    // XP is read from the profile, so reload it too in case it changed elsewhere
    // (for example on the Android app) since sign-in.
    void refreshProfile();
  }, [fetchTasks, fetchSessions, fetchHabits, refreshProfile]);

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const todayLabel = format(new Date(), "EEEE, MMMM d");

  // --- STATS CALCULATION ---
  const stats = useMemo(() => {
    const allLogs = Object.values(logs).flat();
    const habitsCompletedToday = allLogs.filter((l) => l.completed_at === todayStr).length;

    const tasksCompletedToday = tasks.filter(
      (t) => t.status === "completed" && t.completed_at && isToday(new Date(t.completed_at)),
    ).length;

    const sessionsToday = sessions.filter(
      (s) => format(new Date(s.start_time), "yyyy-MM-dd") === todayStr,
    );
    const focusMinutesToday = sessionsToday.reduce((acc, curr) => acc + curr.duration, 0);

    // Productivity Score (Formula: max 100 based on goals: 5 tasks, 120 mins focus, 3 habits)
    const taskScore = Math.min((tasksCompletedToday / 5) * 33, 33);
    const focusScore = Math.min((focusMinutesToday / 120) * 33, 33);
    const habitScore = Math.min((habitsCompletedToday / 3) * 34, 34);
    const productivityScore = Math.round(taskScore + focusScore + habitScore);

    return {
      habitsCompletedToday,
      tasksCompletedToday,
      focusMinutesToday,
      productivityScore,
    };
  }, [tasks, sessions, logs, todayStr]);

  // --- UI LISTS ---
  const pendingTasks = useMemo(() => {
    return tasks
      .filter((t) => t.status !== "completed")
      .sort((a, b) => {
        const pWeight = { high: 3, medium: 2, low: 1 };
        if (pWeight[b.priority] !== pWeight[a.priority]) return pWeight[b.priority] - pWeight[a.priority];
        if (a.deadline && b.deadline) return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
        return 0;
      })
      .slice(0, 5);
  }, [tasks]);

  const activity = useMemo(
    () => summarizeActivity(tasks, sessions, habits, logs),
    [habits, logs, sessions, tasks],
  );
  // Every XP figure below is the server's (ROADMAP B-19).
  const experience = experienceFromProfile(profile);
  const totalExperience = experience?.total ?? 0;
  const gamificationProgress = levelProgress(totalExperience);
  const unlockedCount = activity.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-slide-up sm:space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-label">{todayLabel}</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-heading sm:text-3xl">
            Welcome back, {profile?.username || "there"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Here is your focus, priorities, and daily momentum.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/pomodoro" className="btn-primary">
            <Play size={14} className="fill-current" />
            <span>Start focus</span>
          </Link>
          <Link href="/tasks" className="btn-secondary">
            <span>View tasks</span>
          </Link>
        </div>
      </header>

      {/* Daily KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="Today's summary">
        {[
          {
            label: "Habits today",
            value: stats.habitsCompletedToday.toString(),
            icon: Flame,
            accent: "text-pink-500 dark:text-amber-400",
          },
          {
            label: "Tasks done",
            value: stats.tasksCompletedToday.toString(),
            icon: CheckCircle2,
            accent: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Focus time",
            value: `${Math.floor(stats.focusMinutesToday / 60)}h ${stats.focusMinutesToday % 60}m`,
            icon: Clock,
            accent: "text-purple-600 dark:text-blue-400",
          },
          {
            label: "Daily score",
            value: `${stats.productivityScore}%`,
            icon: TrendingUp,
            accent: "text-heading",
            progress: stats.productivityScore,
          },
        ].map((stat) => (
          <div key={stat.label} className="surface-card flex flex-col justify-between p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">{stat.label}</span>
              <stat.icon size={16} className={`shrink-0 ${stat.accent}`} />
            </div>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-heading tabular-nums sm:text-3xl">
              {stat.value}
            </p>
            {stat.progress !== undefined && (
              <div className="progress-track mt-3 h-1">
                <div className="progress-fill" style={{ width: `${stat.progress}%` }} />
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Actionable Daily Panels */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Top Pending Tasks */}
        <section className="surface-card flex flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-heading">Top priorities</h2>
              <p className="text-xs text-subtle">Highest priority and upcoming deadlines</p>
            </div>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-heading"
            >
              <span>All tasks</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="custom-scrollbar max-h-[340px] flex-1 space-y-2 overflow-y-auto pr-1">
            {pendingTasks.length === 0 ? (
              <div className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--surface-border)] px-6 py-8 text-center">
                <CheckCircle2 size={20} className="text-subtle" />
                <p className="mt-2 text-sm text-muted">No pending tasks</p>
                <p className="mt-0.5 text-xs text-subtle">You&apos;re all caught up for now.</p>
              </div>
            ) : (
              pendingTasks.map((task) => {
                const isOverdue = Boolean(
                  task.deadline && isPast(new Date(task.deadline)) && !isToday(new Date(task.deadline)),
                );
                return (
                  <div
                    key={task.id}
                    className={`group flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                      isOverdue
                        ? "border-rose-500/30 bg-rose-500/[0.06]"
                        : "border-[var(--surface-border)] bg-[var(--surface-inset)] hover:border-[var(--surface-border-strong)]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        aria-label={`Complete ${task.title}`}
                        onClick={() => updateTaskStatus(task.id, "completed")}
                        className="shrink-0 text-subtle transition-colors hover:text-emerald-600 dark:hover:text-emerald-400"
                      >
                        <Circle size={18} />
                      </button>
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-medium ${isOverdue ? "text-rose-600 dark:text-rose-300" : "text-heading"}`}>
                          {task.title}
                        </p>
                        {task.deadline && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-subtle tabular-nums">
                            <Clock size={11} />
                            <span>{format(new Date(task.deadline), "MMM d, h:mm a")}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                        task.priority === "high"
                          ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                          : task.priority === "medium"
                            ? "bg-amber-500/12 text-amber-700 dark:text-amber-400"
                            : "bg-[var(--surface-chip)] text-muted"
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Daily Habits */}
        <section className="surface-card flex flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-heading">Daily habits</h2>
              <p className="text-xs text-subtle">Tap a habit to check in for today</p>
            </div>
            <Link
              href="/habits"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-heading"
            >
              <span>All habits</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="custom-scrollbar max-h-[340px] flex-1 space-y-2 overflow-y-auto pr-1">
            {habits.length === 0 ? (
              <div className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--surface-border)] px-6 py-8 text-center">
                <Target size={20} className="text-subtle" />
                <p className="mt-2 text-sm text-muted">No habits yet</p>
                <p className="mt-0.5 text-xs text-subtle">Create a daily ritual on the Habits tab.</p>
              </div>
            ) : (
              habits.map((habit) => {
                const habitLogs = logs[habit.id] || [];
                const checkedInToday = habitLogs.some((log) => log.completed_at === todayStr);

                return (
                  <button
                    type="button"
                    key={habit.id}
                    onClick={() => void toggleHabitCheckIn(habit.id, todayStr)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                      checkedInToday
                        ? "border-emerald-500/30 bg-emerald-500/[0.07]"
                        : "border-[var(--surface-border)] bg-[var(--surface-inset)] hover:border-[var(--surface-border-strong)]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          checkedInToday
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "border-[var(--surface-border-strong)] bg-[var(--surface)] text-subtle"
                        }`}
                      >
                        {checkedInToday ? <Check size={14} strokeWidth={2.5} /> : <Target size={14} />}
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`block truncate text-sm font-medium ${
                            checkedInToday ? "text-subtle line-through" : "text-heading"
                          }`}
                        >
                          {habit.name}
                        </span>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-subtle tabular-nums">
                          <Flame size={11} className={habit.current_streak > 0 ? "text-pink-500 dark:text-amber-400" : ""} />
                          <span>{habit.current_streak} day streak</span>
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        checkedInToday
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-[var(--surface-chip)] text-muted"
                      }`}
                    >
                      {checkedInToday ? "Done" : "Check in"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Progress & Achievements */}
      <section className="surface-card p-5 sm:p-6" aria-labelledby="gamification-heading">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--surface-border-strong)] bg-[var(--surface-chip)] text-amber-600 dark:text-amber-400">
                <Trophy size={18} />
              </div>
              <div>
                <p className="section-label">Progress</p>
                <h2 id="gamification-heading" className="text-xl font-semibold tracking-tight text-heading tabular-nums">
                  Level {gamificationProgress.level}
                </h2>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-body tabular-nums">
                  {gamificationProgress.earnedThisLevel} / {gamificationProgress.neededThisLevel} XP to Level {gamificationProgress.level + 1}
                </span>
                <span className="text-subtle tabular-nums">{totalExperience} lifetime XP</span>
              </div>
              <div className="progress-track h-2">
                <div className="progress-fill" style={{ width: `${gamificationProgress.percentage}%` }} />
              </div>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2.5 sm:gap-3">
            {[
              {
                label: "Tasks",
                xp: experience?.tasks ?? 0,
                detail: `${activity.tasksCompleted} done`,
                icon: CheckCircle2,
                color: "text-emerald-600 dark:text-emerald-400",
              },
              {
                label: "Focus",
                xp: experience?.focus ?? 0,
                detail: `${activity.focusMinutes}m`,
                icon: Clock,
                color: "text-purple-600 dark:text-blue-400",
              },
              {
                label: "Habits",
                xp: experience?.habits ?? 0,
                detail: `${activity.habitCheckIns} logs`,
                icon: Flame,
                color: "text-pink-500 dark:text-amber-400",
              },
            ].map((source) => (
              <div key={source.label} className="surface-inset p-3 sm:min-w-[120px] sm:p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">{source.label}</span>
                  <source.icon size={14} className={source.color} />
                </div>
                <p className="mt-2 text-base font-semibold text-heading tabular-nums sm:text-lg">
                  {source.xp} <span className="text-xs font-normal text-subtle">XP</span>
                </p>
                <p className="mt-0.5 text-[11px] text-subtle tabular-nums">{source.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 border-t border-[var(--surface-border)] pt-5">
          <div className="mb-3.5 flex items-center justify-between gap-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-heading">
              <Medal size={15} className="text-amber-600 dark:text-amber-400" />
              <span>Milestones</span>
            </h3>
            <span className="text-xs text-subtle tabular-nums">
              {unlockedCount} / {activity.achievements.length} unlocked
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {activity.achievements.map((achievement) => {
              const completion = Math.min(100, (achievement.progress / achievement.target) * 100);
              return (
                <article
                  key={achievement.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    achievement.unlocked
                      ? "border-amber-500/30 bg-amber-500/[0.06]"
                      : "border-[var(--surface-border)] bg-[var(--surface-inset)]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        achievement.unlocked
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-[var(--surface-chip)] text-subtle"
                      }`}
                    >
                      {achievement.unlocked ? <Award size={16} /> : <LockKeyhole size={15} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="truncate text-sm font-medium text-heading">{achievement.name}</h4>
                        <span className="shrink-0 text-[11px] text-subtle tabular-nums">
                          {Math.min(achievement.progress, achievement.target)}/{achievement.target}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-subtle">{achievement.description}</p>
                      <div className="progress-track mt-2.5 h-1">
                        <div
                          className={`h-full rounded-full transition-all ${
                            achievement.unlocked ? "bg-amber-500 dark:bg-amber-400" : "bg-[var(--track-fill)]"
                          }`}
                          style={{ width: `${completion}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
