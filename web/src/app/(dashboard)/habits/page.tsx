"use client";

import { useEffect, useState, useMemo } from "react";
import { useHabitStore, Habit, HabitLog } from "@/store/habitStore";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Flame,
  GripVertical,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  format,
  subDays,
  differenceInDays,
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

export default function HabitsPage() {
  const {
    habits,
    logs,
    loading,
    error,
    fetchHabits,
    addHabit,
    updateHabit,
    toggleHabitCheckIn,
    checkInHabit,
    deleteHabit,
    reorderHabits,
    clearError,
  } = useHabitStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);
  const [draggedHabitId, setDraggedHabitId] = useState<string | null>(null);
  const [backdateHabit, setBackdateHabit] = useState<Habit | null>(null);
  const [habitPendingDeletion, setHabitPendingDeletion] = useState<Habit | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [backdateDate, setBackdateDate] = useState(format(subDays(new Date(), 1), "yyyy-MM-dd"));

  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "n_times_a_week">("daily");
  const [targetDays, setTargetDays] = useState(7);

  useEffect(() => {
    fetchHabits();
  }, [fetchHabits]);

  const openAddModal = () => {
    clearError();
    setEditingHabit(null);
    setName("");
    setFrequency("daily");
    setTargetDays(7);
    setIsModalOpen(true);
  };

  const openEditModal = (habit: Habit, e: React.MouseEvent) => {
    e.stopPropagation();
    clearError();
    setEditingHabit(habit);
    setName(habit.name);
    setFrequency(habit.frequency);
    setTargetDays(habit.target_days_per_week);
    setIsModalOpen(true);
  };

  const openBackdateModal = (habit: Habit, e: React.MouseEvent) => {
    e.stopPropagation();
    clearError();
    setBackdateHabit(habit);
    setBackdateDate(format(subDays(new Date(), 1), "yyyy-MM-dd"));
  };

  const saveBackdatedCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backdateHabit) return;
    const saved = await checkInHabit(backdateHabit.id, backdateDate);
    if (saved) setBackdateHabit(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingHabit) {
      await updateHabit(editingHabit.id, {
        name,
        frequency,
        target_days_per_week: frequency === "daily" ? 7 : frequency === "weekly" ? 1 : targetDays,
      });
    } else {
      await addHabit(
        name,
        frequency,
        frequency === "daily" ? 7 : frequency === "weekly" ? 1 : targetDays,
      );
    }

    if (!useHabitStore.getState().error) setIsModalOpen(false);
  };

  const moveHabit = (habitId: string, direction: -1 | 1) => {
    const currentIndex = habits.findIndex((habit) => habit.id === habitId);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= habits.length) return;
    const next = [...habits];
    [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
    void reorderHabits(next.map((habit) => habit.id));
  };

  const dropHabit = (targetHabitId: string) => {
    if (!draggedHabitId || draggedHabitId === targetHabitId) return;
    const next = [...habits];
    const sourceIndex = next.findIndex((habit) => habit.id === draggedHabitId);
    const targetIndex = next.findIndex((habit) => habit.id === targetHabitId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const [moved] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, moved);
    setDraggedHabitId(null);
    void reorderHabits(next.map((habit) => habit.id));
  };

  const confirmDeleteHabit = async () => {
    if (!habitPendingDeletion) return;
    setDeleting(true);
    const removed = await deleteHabit(habitPendingDeletion.id);
    setDeleting(false);
    if (removed) setHabitPendingDeletion(null);
  };

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const last7Days = Array.from({ length: 7 }).map((_, i) => subDays(new Date(), 6 - i));

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-slide-up sm:space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-3xl">Habits</h1>
          <p className="mt-1 text-sm text-muted">Build consistency through daily check-ins and streaks.</p>
        </div>
        <button type="button" onClick={openAddModal} className="btn-primary w-full sm:w-auto">
          <Plus size={16} />
          <span>New habit</span>
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-200">
          <AlertCircle size={16} className="shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {loading && habits.length === 0 ? (
        <div className="flex justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--surface-border-strong)] border-t-[var(--color-primary)]" />
        </div>
      ) : habits.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <p className="text-sm font-medium text-heading">No habits tracked yet</p>
          <p className="mt-1 text-xs text-subtle">Create your first habit to start building a streak.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {habits.map((habit) => {
            const habitLogs = logs[habit.id] || [];
            const checkedInToday = habitLogs.some((log) => log.completed_at === todayStr);
            const isExpanded = expandedHabitId === habit.id;

            return (
              <div
                key={habit.id}
                draggable
                onDragStart={() => setDraggedHabitId(habit.id)}
                onDragEnd={() => setDraggedHabitId(null)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => dropHabit(habit.id)}
                className={`surface-card group overflow-hidden hover:border-[var(--surface-border-strong)] ${
                  isExpanded ? "md:col-span-2" : ""
                } ${
                  draggedHabitId === habit.id ? "border-[var(--color-primary)] opacity-50" : ""
                }`}
              >
                <div className="cursor-pointer p-5" onClick={() => setExpandedHabitId(isExpanded ? null : habit.id)}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-xl border active:cursor-grabbing ${
                          checkedInToday
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "border-[var(--surface-border)] bg-[var(--surface-inset)] text-subtle"
                        }`}
                        title="Drag to reorder"
                      >
                        <GripVertical size={16} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-heading">{habit.name}</h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted tabular-nums">
                          <span className="inline-flex items-center gap-1 text-pink-500 dark:text-amber-400">
                            <Flame size={12} />
                            <span>{habit.current_streak} streak</span>
                          </span>
                          <span className="opacity-40">·</span>
                          <span className="text-subtle">Best {habit.longest_streak}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <div className="flex items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                        <button
                          type="button"
                          aria-label={`Move ${habit.name} up`}
                          disabled={habits[0]?.id === habit.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            moveHabit(habit.id, -1);
                          }}
                          className="icon-btn p-1.5"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${habit.name} down`}
                          disabled={habits[habits.length - 1]?.id === habit.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            moveHabit(habit.id, 1);
                          }}
                          className="icon-btn p-1.5"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Check in ${habit.name} for a previous day`}
                          onClick={(e) => openBackdateModal(habit, e)}
                          className="icon-btn p-1.5 hover:text-emerald-600 dark:hover:text-emerald-400"
                        >
                          <CalendarDays size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${habit.name}`}
                          onClick={(e) => openEditModal(habit, e)}
                          className="icon-btn p-1.5"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${habit.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setHabitPendingDeletion(habit);
                          }}
                          className="icon-btn p-1.5 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <span className="p-1.5 text-subtle">
                        <ChevronDown
                          size={15}
                          className={`transition-transform duration-200 ${isExpanded ? "rotate-180 text-heading" : ""}`}
                        />
                      </span>
                    </div>
                  </div>

                  {/* Bottom row: 7-day strip + today toggle */}
                  <div className="mt-5 flex flex-col justify-between gap-3.5 sm:flex-row sm:items-end">
                    <div className="grid grid-cols-7 gap-1.5">
                      {last7Days.map((dayDate) => {
                        const dayStr = format(dayDate, "yyyy-MM-dd");
                        const isCompleted = habitLogs.some((log) => log.completed_at === dayStr);
                        const isCurrentDay = dayStr === todayStr;
                        const isBeforeHabit = dayStr < format(new Date(habit.created_at), "yyyy-MM-dd");
                        return (
                          <div key={dayStr} className="flex flex-col items-center gap-1">
                            <span className="text-[10px] font-medium text-subtle">
                              {format(dayDate, "EEEEE")}
                            </span>
                            <button
                              type="button"
                              disabled={isBeforeHabit}
                              onClick={(event) => {
                                event.stopPropagation();
                                void toggleHabitCheckIn(habit.id, dayStr);
                              }}
                              title={`${format(dayDate, "MMM d, yyyy")} · ${isCompleted ? "Click to undo" : "Click to check in"}`}
                              aria-label={`${isCompleted ? "Remove" : "Add"} ${habit.name} check-in for ${format(dayDate, "MMMM d, yyyy")}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-25 ${
                                isCompleted
                                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                  : isCurrentDay
                                    ? "border-[var(--color-primary)] bg-[var(--surface-chip)] text-heading"
                                    : "border-[var(--surface-border)] bg-[var(--surface-inset)] text-subtle hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-400"
                              }`}
                            >
                              {isCompleted ? <Check size={13} strokeWidth={2.5} /> : format(dayDate, "d")}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleHabitCheckIn(habit.id, todayStr);
                      }}
                      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                        checkedInToday
                          ? "border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600 dark:text-emerald-400 dark:hover:text-rose-300"
                          : "btn-primary px-3.5 py-2 text-xs"
                      }`}
                    >
                      {checkedInToday && <Check size={14} />}
                      <span>{checkedInToday ? "Done · undo" : "Check in"}</span>
                    </button>
                  </div>
                </div>

                {/* Expanded Detailed View */}
                {isExpanded && (
                  <div
                    className="border-t border-[var(--surface-border)] bg-[var(--surface-inset)] p-5 animate-fade-in"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <HabitDetails
                      habit={habit}
                      logs={habitLogs}
                      onToggle={(dayStr) => toggleHabitCheckIn(habit.id, dayStr)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="habit-modal-title"
          onKeyDown={(event) => event.key === "Escape" && setIsModalOpen(false)}
        >
          <div className="surface-modal w-full max-w-md p-6 animate-scale-in">
            <div className="mb-5 flex items-center justify-between">
              <h2 id="habit-modal-title" className="text-lg font-semibold text-heading">
                {editingHabit ? "Edit habit" : "New habit"}
              </h2>
              <button type="button" aria-label="Close" onClick={() => setIsModalOpen(false)} className="icon-btn">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted">Habit name *</label>
                <input
                  autoFocus
                  required
                  type="text"
                  placeholder="e.g. Read 20 pages"
                  className="input-field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted">Frequency</label>
                <select
                  className="input-field"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as Habit["frequency"])}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Once a week</option>
                  <option value="n_times_a_week">Multiple times a week</option>
                </select>
              </div>

              {frequency === "n_times_a_week" && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted">Target days per week</label>
                  <input
                    type="number"
                    min="1"
                    max="7"
                    required
                    className="input-field"
                    value={targetDays}
                    onChange={(e) => setTargetDays(parseInt(e.target.value))}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[var(--surface-border)] pt-4">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-ghost">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingHabit ? "Save changes" : "Create habit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Backdate Check-in Modal */}
      {backdateHabit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="backdate-check-in-title"
          onKeyDown={(event) => event.key === "Escape" && setBackdateHabit(null)}
        >
          <div className="surface-modal w-full max-w-md p-6 animate-scale-in">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="backdate-check-in-title" className="text-lg font-semibold text-heading">
                  Previous-day check-in
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Add a missed check-in for <span className="font-medium text-heading">{backdateHabit.name}</span>.
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setBackdateHabit(null)} className="icon-btn">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveBackdatedCheckIn} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Date *</span>
                <input
                  required
                  type="date"
                  min={format(new Date(backdateHabit.created_at), "yyyy-MM-dd")}
                  max={format(subDays(new Date(), 1), "yyyy-MM-dd")}
                  value={backdateDate}
                  onChange={(e) => setBackdateDate(e.target.value)}
                  className="input-field"
                />
              </label>
              {(logs[backdateHabit.id] ?? []).some((log) => log.completed_at === backdateDate) && (
                <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  This habit is already checked in on the selected date.
                </p>
              )}
              <div className="flex justify-end gap-2.5 border-t border-[var(--surface-border)] pt-4">
                <button type="button" onClick={() => setBackdateHabit(null)} className="btn-ghost">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={(logs[backdateHabit.id] ?? []).some((log) => log.completed_at === backdateDate)}
                  className="btn-primary"
                >
                  Add check-in
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(habitPendingDeletion)}
        title="Delete this habit?"
        description={
          <>
            <strong className="text-heading">{habitPendingDeletion?.name}</strong> and all{" "}
            {habitPendingDeletion ? logs[habitPendingDeletion.id]?.length ?? 0 : 0} of its
            check-ins will be permanently deleted, and the XP earned from them will be
            removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete habit"
        busy={deleting}
        onConfirm={() => void confirmDeleteHabit()}
        onCancel={() => setHabitPendingDeletion(null)}
      />
    </div>
  );
}

// --- HabitDetails Subcomponent ---
function HabitDetails({
  habit,
  logs,
  onToggle,
}: {
  habit: Habit;
  logs: HabitLog[];
  onToggle: (dayStr: string) => Promise<boolean>;
}) {
  const [viewMode, setViewMode] = useState<"week" | "month" | "year">("month");
  const [currentDate, setCurrentDate] = useState(new Date());

  const stats = useMemo(() => {
    const logSet = new Set(logs.map((l) => l.completed_at));
    const today = new Date();
    const created = new Date(habit.created_at);

    const countCompleted = (days: number) => {
      let count = 0;
      for (let i = 0; i < days; i++) {
        if (logSet.has(format(subDays(today, i), "yyyy-MM-dd"))) count++;
      }
      return count;
    };

    const pastWeek = countCompleted(7);
    const pastMonth = countCompleted(30);
    const pastYear = countCompleted(365);

    const daysSinceCreated = Math.max(1, differenceInDays(today, created) + 1);
    const allTimeCount = logSet.size;

    return {
      week: Math.round((pastWeek / 7) * 100),
      month: Math.round((pastMonth / 30) * 100),
      year: Math.round((pastYear / 365) * 100),
      allTime: Math.round((allTimeCount / daysSinceCreated) * 100),
    };
  }, [logs, habit.created_at]);

  const calendarDays = useMemo(() => {
    let start, end;
    if (viewMode === "week") {
      start = startOfWeek(currentDate);
      end = endOfWeek(currentDate);
    } else if (viewMode === "month") {
      start = startOfWeek(startOfMonth(currentDate));
      end = endOfWeek(endOfMonth(currentDate));
    } else {
      start = startOfYear(currentDate);
      end = endOfYear(currentDate);
    }
    return eachDayOfInterval({ start, end });
  }, [viewMode, currentDate]);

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
    return format(currentDate, "yyyy");
  };

  const logSet = new Set(logs.map((l) => l.completed_at));

  return (
    <div className="space-y-6">
      <div>
        <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <BarChart2 size={14} />
          <span>Completion rates</span>
        </h4>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label="Past 7 days" percentage={stats.week} />
          <StatBox label="Past 30 days" percentage={stats.month} />
          <StatBox label="Past year" percentage={stats.year} />
          <StatBox label="All time" percentage={stats.allTime} />
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
              <CalendarDays size={14} />
              <span>Activity calendar</span>
            </h4>
            <p className="mt-0.5 text-[11px] text-subtle">Click any eligible day to check in or undo.</p>
          </div>

          <div className="segmented-control inline-flex w-fit items-center gap-1">
            {(["week", "month", "year"] as const).map((mode) => (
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
            <button type="button" onClick={handlePrev} aria-label="Previous period" className="icon-btn p-1.5">
              <ChevronLeft size={17} />
            </button>
            <span className="text-xs font-semibold text-heading">{getLabel()}</span>
            <button type="button" onClick={handleNext} aria-label="Next period" className="icon-btn p-1.5">
              <ChevronRight size={17} />
            </button>
          </div>

          <div
            className={`grid gap-1 ${
              viewMode === "year"
                ? "grid-cols-12 overflow-x-auto no-scrollbar sm:grid-cols-[repeat(26,_minmax(0,_1fr))] lg:grid-cols-[repeat(53,_minmax(0,_1fr))]"
                : "grid-cols-7"
            }`}
          >
            {viewMode !== "year" &&
              ["S", "M", "T", "W", "T", "F", "S"].map((day, i) => (
                <div key={i} className="mb-1 text-center text-[10px] font-medium text-subtle">
                  {day}
                </div>
              ))}

            {calendarDays.map((day) => {
              const dayStr = format(day, "yyyy-MM-dd");
              const isCompleted = logSet.has(dayStr);
              const isCurrentMonth = viewMode === "month" ? day.getMonth() === currentDate.getMonth() : true;
              const isEligible =
                dayStr <= format(new Date(), "yyyy-MM-dd") &&
                dayStr >= format(new Date(habit.created_at), "yyyy-MM-dd");

              if (viewMode === "year") {
                return (
                  <button
                    type="button"
                    key={dayStr}
                    disabled={!isEligible}
                    onClick={() => void onToggle(dayStr)}
                    title={`${format(day, "MMM d, yyyy")}${isCompleted ? " · Click to undo" : isEligible ? " · Click to check in" : ""}`}
                    aria-label={`${isCompleted ? "Remove" : "Add"} ${habit.name} check-in for ${format(day, "MMMM d, yyyy")}`}
                    className={`h-3 w-3 rounded-[2px] transition-colors disabled:cursor-not-allowed disabled:opacity-25 sm:h-3.5 sm:w-3.5 ${
                      isCompleted ? "bg-emerald-500" : "bg-[var(--track-bg)]"
                    } ${isEligible ? "hover:ring-1 hover:ring-emerald-400" : ""}`}
                  />
                );
              }

              return (
                <button
                  type="button"
                  key={dayStr}
                  disabled={!isEligible}
                  onClick={() => void onToggle(dayStr)}
                  title={`${format(day, "MMM d, yyyy")}${isCompleted ? " · Click to undo" : isEligible ? " · Click to check in" : ""}`}
                  aria-label={`${isCompleted ? "Remove" : "Add"} ${habit.name} check-in for ${format(day, "MMMM d, yyyy")}`}
                  className={`flex aspect-square items-center justify-center rounded-lg border text-xs font-medium tabular-nums transition-colors disabled:cursor-not-allowed ${
                    !isCurrentMonth ? "opacity-25" : ""
                  } ${
                    isCompleted
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600 dark:text-emerald-400 dark:hover:text-rose-300"
                      : isEligible
                        ? "border-[var(--surface-border)] bg-[var(--surface-inset)] text-muted hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-400"
                        : "border-[var(--surface-border)] bg-[var(--surface-inset)] text-subtle opacity-30"
                  }`}
                >
                  {format(day, "d")}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, percentage }: { label: string; percentage: number }) {
  return (
    <div className="surface-card p-3.5 text-center">
      <span className="block text-[11px] font-medium text-subtle">{label}</span>
      <div className="mt-1 flex items-baseline justify-center gap-0.5 tabular-nums">
        <span className="text-xl font-semibold text-heading">{percentage}</span>
        <span className="text-xs font-medium text-subtle">%</span>
      </div>
    </div>
  );
}
