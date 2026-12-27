import { create } from 'zustand'
import { supabase } from '@/lib/supabase'
import { notifyPeriodComplete, playAlarm, stopAlarm } from '@/lib/alarm'
import { isSameLocalDay, splitIntervalByLocalDay } from '@/lib/sessionSplit'
import { startTicker } from '@/lib/ticker'
import { useProjectStore } from '@/store/projectStore'
import { useTaskStore } from '@/store/taskStore'
import { useAuthStore } from '@/store/authStore'

export type PomodoroMode = 'focus' | 'shortBreak' | 'longBreak'

export interface PomodoroSession {
  id: string
  user_id: string
  project_id: string
  task_id: string | null
  duration: number
  planned_duration: number
  start_time: string
  end_time: string
  // True for entries logged by hand rather than recorded by the timer. Manual
  // entries earn focus minutes but not the completed-session bonus (B-20).
  is_manual: boolean
  // What the user wrote about the session, and their estimate of how far along
  // the task is afterwards (0-100). Both optional; neither affects XP.
  progress_note: string | null
  progress_percent: number | null
}

export const PROGRESS_NOTE_MAX_LENGTH = 2000

export interface SessionEditInput {
  taskId: string | null
  projectId: string | null
  /** datetime-local value, e.g. 2026-11-26T09:30 */
  startedAt: string
  durationMinutes: number
  note: string
  percent: number | null
}

export interface ManualFocusSessionInput {
  taskId: string | null
  projectId: string | null
  durationMinutes: number
  startedAt: string
}

interface TimerSnapshot {
  timeRemaining: number
  isActive: boolean
  mode: PomodoroMode
  focusDuration: number
  shortBreakDuration: number
  longBreakDuration: number
  sessionsCompleted: number
  startTime: string | null
  currentTaskId: string | null
  currentProjectId: string | null
  currentSessionDbId: string | null
  targetEndTime: number | null
  // Per-day segment tracking (optional for compatibility with older snapshots).
  segmentStartTime?: string | null
  segmentStartRemaining?: number | null
  activeRunStartedAt?: string | null
  activeRunStartRemaining?: number | null
}

interface PomodoroState {
  sessions: PomodoroSession[]
  loading: boolean
  error: string | null
  hydrated: boolean
  timeRemaining: number
  isActive: boolean
  mode: PomodoroMode
  focusDuration: number
  shortBreakDuration: number
  longBreakDuration: number
  sessionsCompleted: number
  startTime: Date | null
  currentTaskId: string | null
  currentProjectId: string | null
  currentSessionDbId: string | null
  targetEndTime: number | null
  segmentStartTime: Date | null
  segmentStartRemaining: number | null
  activeRunStartedAt: Date | null
  activeRunStartRemaining: number | null
  periodMessage: string | null
  alarmRinging: boolean
  fetchSessions: () => Promise<void>
  addManualSession: (input: ManualFocusSessionInput) => Promise<boolean>
  /**
   * Edits a past session: its task or project, start time, length, progress
   * note and task-progress estimate (null clears it). The session the timer is
   * still writing to only accepts note and estimate changes.
   */
  updateSession: (sessionId: string, input: SessionEditInput) => Promise<boolean>
  /** Permanently deletes a session that the timer is not using. */
  deleteSession: (sessionId: string) => Promise<boolean>
  hydrateTimer: () => void
  updateSettings: (focus: number, short: number, long: number) => void
  setMode: (mode: PomodoroMode) => void
  setTask: (taskId: string | null) => Promise<void>
  startTimer: () => Promise<boolean>
  pauseTimer: () => Promise<void>
  resetTimer: () => Promise<void>
  tick: () => void
  completeSession: () => Promise<PomodoroMode>
  clearError: () => void
  /** Silences the alarm and hides the completion message. */
  dismissPeriodMessage: () => void
}

const TIMER_STORAGE_KEY = 'onestep-pomodoro-timer-v2'

/**
 * The countdown lives at module scope so it keeps running while the user
 * navigates away from /pomodoro. It used to be a setInterval inside the page
 * component, so leaving the page stopped the clock, the alarm, and the write
 * that records the session's duration (ROADMAP B-1).
 */
let stopTicker: (() => void) | null = null
let completionInProgress = false
let rolloverPromise: Promise<void> | null = null
let lastRolloverAttemptAt = 0
const ROLLOVER_RETRY_COOLDOWN_MS = 15_000

/** Timer sessions run to their planned length; drives the long-break cadence. */
function countCompletedSessions(sessions: PomodoroSession[]): number {
  return sessions.filter((session) => (
    !session.is_manual
    && session.planned_duration > 0
    && session.duration >= session.planned_duration
  )).length
}

function sortByStartDesc(sessions: PomodoroSession[]): PomodoroSession[] {
  return [...sessions].sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())
}

/** A timestamp as a datetime-local value, the form the edit dialog uses. */
function toLocalMinute(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function persistTimer(state: PomodoroState) {
  if (typeof window === 'undefined') return
  const snapshot: TimerSnapshot = {
    timeRemaining: state.timeRemaining,
    isActive: state.isActive,
    mode: state.mode,
    focusDuration: state.focusDuration,
    shortBreakDuration: state.shortBreakDuration,
    longBreakDuration: state.longBreakDuration,
    sessionsCompleted: state.sessionsCompleted,
    startTime: state.startTime?.toISOString() ?? null,
    currentTaskId: state.currentTaskId,
    currentProjectId: state.currentProjectId,
    currentSessionDbId: state.currentSessionDbId,
    targetEndTime: state.targetEndTime,
    segmentStartTime: state.segmentStartTime?.toISOString() ?? null,
    segmentStartRemaining: state.segmentStartRemaining,
    activeRunStartedAt: state.activeRunStartedAt?.toISOString() ?? null,
    activeRunStartRemaining: state.activeRunStartRemaining,
  }
  window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(snapshot))
}

function clearPersistedTimer() {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(TIMER_STORAGE_KEY)
  }
}

export const usePomodoroStore = create<PomodoroState>((set, get) => {
  const stopTicking = () => {
    stopTicker?.()
    stopTicker = null
  }

  const startTicking = () => {
    if (typeof window === 'undefined' || stopTicker) return
    stopTicker = startTicker(() => get().tick())
  }

  // The completion message stays up until dismissed or the next period starts,
  // so someone returning after the alarm has stopped still sees what happened.
  const announceCompletion = (completedMode: PomodoroMode) => {
    const message = notifyPeriodComplete(completedMode, () => get().dismissPeriodMessage())
    set({ periodMessage: message, alarmRinging: true })
    void playAlarm(() => set({ alarmRinging: false })).then((started) => {
      if (!started) set({ alarmRinging: false })
    })
  }

  const silence = () => {
    stopAlarm()
    set({ periodMessage: null, alarmRinging: false })
  }

  /**
   * Flushes elapsed focus time for the active DB segment and splits across
   * local midnight boundaries whenever an uninterrupted run spans days.
   */
  const flushFocusProgress = async ({
    endTime,
    finalRemaining,
    isCompletion,
    keepAlive,
  }: {
    endTime: Date
    finalRemaining: number
    isCompletion: boolean
    keepAlive: boolean
  }) => {
    const state = get()
    if (state.mode !== 'focus' || !state.currentSessionDbId) return

    const segmentId = state.currentSessionDbId
    const segStart = state.segmentStartTime ?? state.startTime ?? endTime
    const segStartRem = state.segmentStartRemaining ?? state.focusDuration
    const runStart = state.activeRunStartedAt ?? segStart
    const runStartRem = state.activeRunStartRemaining ?? segStartRem

    const priorSegmentSeconds = Math.max(0, segStartRem - runStartRem)
    const activeRunSeconds = Math.max(0, runStartRem - finalRemaining)
    const totalSegmentMinutes = isCompletion
      ? Math.max(1, Math.ceil((priorSegmentSeconds + activeRunSeconds) / 60))
      : Math.floor((priorSegmentSeconds + activeRunSeconds) / 60)

    // Fast path: everything occurred on the same local calendar day.
    if (isSameLocalDay(segStart, endTime)) {
      const { data, error } = await supabase
        .from('pomodoro_sessions')
        .update({ duration: totalSegmentMinutes, end_time: endTime.toISOString() })
        .eq('id', segmentId)
        .select()
        .single()

      if (error) {
        set({ error: error.message })
      } else if (data) {
        const updated = data as PomodoroSession
        const sessions = sortByStartDesc(
          get().sessions.map((session) => (session.id === segmentId ? updated : session)),
        )
        set({
          sessions,
          sessionsCompleted: countCompletedSessions(sessions),
          activeRunStartedAt: keepAlive ? state.activeRunStartedAt : null,
          activeRunStartRemaining: keepAlive ? state.activeRunStartRemaining : null,
        })
        await useAuthStore.getState().refreshProfile()
      }
      return
    }

    // Cross-midnight path: split the active run across local calendar days.
    const priorMinutes = Math.floor(priorSegmentSeconds / 60)
    const activeRunMinutes = Math.max(0, totalSegmentMinutes - priorMinutes)
    const slices = splitIntervalByLocalDay(runStart, endTime, activeRunMinutes)
    const firstSlice = slices[0]
    const firstDayMinutes = priorMinutes + firstSlice.durationMinutes

    let nextSessions = [...get().sessions]

    if (firstDayMinutes > 0) {
      const { data, error } = await supabase
        .from('pomodoro_sessions')
        .update({ duration: firstDayMinutes, end_time: firstSlice.end.toISOString() })
        .eq('id', segmentId)
        .select()
        .single()

      if (error) {
        set({ error: error.message })
        return
      }
      if (data) {
        const updated = data as PomodoroSession
        nextSessions = nextSessions.map((session) => (session.id === segmentId ? updated : session))
      }
    } else {
      // No whole minute fell on the starting day (e.g., started at 23:59:55).
      // Remove the empty stub row so history only shows days with focus time.
      const { error } = await supabase
        .from('pomodoro_sessions')
        .delete()
        .eq('id', segmentId)
      if (!error) {
        nextSessions = nextSessions.filter((session) => session.id !== segmentId)
      }
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    let projectId = state.currentProjectId
    let taskId = state.currentTaskId
    if (taskId) {
      const task = useTaskStore.getState().tasks.find((item) => item.id === taskId)
      if (task) projectId = task.project_id
      else taskId = null
    }
    if (!projectId) {
      projectId = (await useProjectStore.getState().ensureMiscProject())?.id ?? null
    }
    if (!projectId) return

    let remainingCursor = Math.max(0, runStartRem - Math.round(firstSlice.spanMs / 1000))
    let nextDbId: string | null = null
    let nextSegStart: Date | null = null
    let nextSegStartRem: number | null = null

    for (let i = 1; i < slices.length; i += 1) {
      const slice = slices[i]
      const isLastSlice = i === slices.length - 1
      const sliceStartRemaining = remainingCursor
      remainingCursor = Math.max(0, remainingCursor - Math.round(slice.spanMs / 1000))

      // Skip zero-minute trailing slices unless the timer is still running on this day.
      if (slice.durationMinutes === 0 && !(isLastSlice && keepAlive)) {
        continue
      }

      // On completion, the final day's planned_duration matches its allocated
      // minutes so completing a cross-day Pomodoro awards the +10 session bonus
      // exactly once (and never twice). Mid-session, planned_duration reflects
      // the remaining countdown at the start of that day.
      const plannedDuration = isLastSlice && isCompletion
        ? Math.max(1, slice.durationMinutes)
        : Math.max(1, Math.ceil(sliceStartRemaining / 60))

      const { data, error } = await supabase
        .from('pomodoro_sessions')
        .insert([{
          user_id: user.id,
          task_id: taskId,
          project_id: projectId,
          duration: slice.durationMinutes,
          planned_duration: plannedDuration,
          start_time: slice.start.toISOString(),
          end_time: slice.end.toISOString(),
          is_manual: false,
        }])
        .select()
        .single()

      if (error) {
        set({ error: error.message })
        continue
      }

      if (data) {
        const inserted = data as PomodoroSession
        nextSessions = [inserted, ...nextSessions]
        if (isLastSlice) {
          nextDbId = inserted.id
          nextSegStart = slice.start
          nextSegStartRem = sliceStartRemaining
        }
      }
    }

    const sorted = sortByStartDesc(nextSessions)
    set({
      sessions: sorted,
      sessionsCompleted: countCompletedSessions(sorted),
      currentSessionDbId: isCompletion ? null : nextDbId,
      segmentStartTime: isCompletion ? null : nextSegStart,
      segmentStartRemaining: isCompletion ? null : nextSegStartRem,
      activeRunStartedAt: keepAlive ? nextSegStart : null,
      activeRunStartRemaining: keepAlive ? nextSegStartRem : null,
      error: null,
    })
    persistTimer(get())
    await useAuthStore.getState().refreshProfile()
  }

  const triggerMidnightRollover = () => {
    if (rolloverPromise || completionInProgress) return
    const nowMs = Date.now()
    if (nowMs - lastRolloverAttemptAt < ROLLOVER_RETRY_COOLDOWN_MS) return
    lastRolloverAttemptAt = nowMs
    rolloverPromise = flushFocusProgress({
      endTime: new Date(),
      finalRemaining: get().timeRemaining,
      isCompletion: false,
      keepAlive: true,
    }).finally(() => {
      rolloverPromise = null
    })
  }

  return {
    sessions: [],
    loading: false,
    error: null,
    hydrated: false,
    timeRemaining: 25 * 60,
    isActive: false,
    mode: 'focus',
    focusDuration: 25 * 60,
    shortBreakDuration: 5 * 60,
    longBreakDuration: 15 * 60,
    sessionsCompleted: 0,
    startTime: null,
    currentTaskId: null,
    currentProjectId: null,
    currentSessionDbId: null,
    targetEndTime: null,
    segmentStartTime: null,
    segmentStartRemaining: null,
    activeRunStartedAt: null,
    activeRunStartRemaining: null,
    periodMessage: null,
    alarmRinging: false,

    clearError: () => set({ error: null }),

    dismissPeriodMessage: () => silence(),

    fetchSessions: async () => {
      set({ loading: true, error: null })
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        set({ loading: false })
        return
      }

      const { data, error } = await supabase
        .from('pomodoro_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('start_time', { ascending: false })

      const sessions = error ? get().sessions : data as PomodoroSession[]
      set({
        sessions,
        sessionsCompleted: countCompletedSessions(sessions),
        loading: false,
        error: error?.message ?? null,
      })
    },

    addManualSession: async ({ taskId, projectId, durationMinutes, startedAt }) => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return false

      const task = taskId
        ? useTaskStore.getState().tasks.find((item) => item.id === taskId)
        : null
      const project = task
        ? useProjectStore.getState().projects.find((item) => item.id === task.project_id)
        : useProjectStore.getState().projects.find((item) => item.id === projectId)
      if ((taskId && !task) || !project) {
        set({ error: 'Select a valid open task or project for the manual focus entry.' })
        return false
      }

      const duration = Math.round(durationMinutes)
      const start = new Date(startedAt)
      if (!Number.isFinite(duration) || duration < 1 || Number.isNaN(start.getTime())) {
        set({ error: 'Enter a valid start time and focus duration.' })
        return false
      }

      // Mirror the database limits so the user gets a readable message instead
      // of a raised exception (see supabase/milestone_1_integrity.sql, S-2).
      if (duration > 1440) {
        set({ error: 'A single focus entry cannot be longer than 24 hours (1440 minutes).' })
        return false
      }
      if (start.getTime() > Date.now() + 60_000) {
        set({ error: 'Focus time cannot be logged with a start time in the future.' })
        return false
      }

      const end = new Date(start.getTime() + duration * 60 * 1000)
      const slices = splitIntervalByLocalDay(start, end, duration)
        .filter((slice) => slice.durationMinutes > 0)

      const rows = slices.map((slice) => ({
        user_id: user.id,
        task_id: task?.id ?? null,
        project_id: project.id,
        duration: slice.durationMinutes,
        planned_duration: slice.durationMinutes,
        start_time: slice.start.toISOString(),
        end_time: slice.end.toISOString(),
        // Requires supabase/milestone_2_xp_fixes.sql.
        is_manual: true,
      }))

      const { data, error } = await supabase
        .from('pomodoro_sessions')
        .insert(rows)
        .select()

      if (error || !data?.length) {
        set({ error: error?.message ?? 'Unable to add manual focus time.' })
        return false
      }

      const inserted = data as PomodoroSession[]
      set((state) => ({
        sessions: sortByStartDesc([...inserted, ...state.sessions]),
        // sessionsCompleted is deliberately left alone: it drives the "long
        // break after every fourth session" cadence, and logging past focus
        // time should not shift it (B-2).
        error: null,
      }))
      await useAuthStore.getState().refreshProfile()
      return true
    },

    updateSession: async (sessionId, input) => {
      const original = get().sessions.find((session) => session.id === sessionId)
      if (!original) {
        set({ error: 'That session no longer exists. Refresh the page and try again.' })
        return false
      }

      const note = input.note.trim()
      if (note.length > PROGRESS_NOTE_MAX_LENGTH) {
        set({ error: `Progress notes are limited to ${PROGRESS_NOTE_MAX_LENGTH} characters.` })
        return false
      }
      const percent = input.taskId ? input.percent : null
      if (percent !== null && (!Number.isInteger(percent) || percent < 0 || percent > 100)) {
        set({ error: 'Progress must be a whole number from 0 to 100.' })
        return false
      }

      // Requires supabase/milestone_2_session_progress.sql.
      const patch: Record<string, unknown> = { progress_note: note || null, progress_percent: percent }

      // The timer still writes duration and end time to its current session,
      // so only the note and estimate may change until it finishes or resets.
      if (sessionId !== get().currentSessionDbId) {
        const task = input.taskId
          ? useTaskStore.getState().tasks.find((item) => item.id === input.taskId)
          : null
        const project = task
          ? useProjectStore.getState().projects.find((item) => item.id === task.project_id)
          : useProjectStore.getState().projects.find((item) => item.id === input.projectId)
        if ((input.taskId && !task) || !project) {
          set({ error: 'Select a valid task or project for this session.' })
          return false
        }

        const duration = Math.round(input.durationMinutes)
        const start = new Date(input.startedAt)
        if (!Number.isFinite(duration) || duration < 0 || Number.isNaN(start.getTime())) {
          set({ error: 'Enter a valid start time and focus duration.' })
          return false
        }
        // Same limits as the database (supabase/milestone_1_integrity.sql, S-2).
        if (duration > 1440) {
          set({ error: 'A single focus session cannot be longer than 24 hours (1440 minutes).' })
          return false
        }
        if (start.getTime() > Date.now() + 60_000) {
          set({ error: 'A focus session cannot start in the future.' })
          return false
        }

        if ((task?.id ?? null) !== original.task_id || project.id !== original.project_id) {
          patch.task_id = task?.id ?? null
          patch.project_id = project.id
        }

        // The form works to the minute. Leave the stored timestamps alone unless
        // the start or the length actually changed, so opening and saving a
        // timer session does not round its times.
        const startChanged = input.startedAt !== toLocalMinute(original.start_time)
        if (startChanged || duration !== original.duration) {
          const startTime = startChanged ? start : new Date(original.start_time)
          patch.start_time = startTime.toISOString()
          patch.end_time = new Date(startTime.getTime() + duration * 60_000).toISOString()
          patch.duration = duration
          // A manual entry's plan is its own length (it never earns the
          // completed-session bonus); a timer session keeps the length it was
          // started with, so shortening it removes the bonus.
          if (original.is_manual) patch.planned_duration = Math.max(1, duration)
        }
      }

      const { data, error } = await supabase
        .from('pomodoro_sessions')
        .update(patch)
        .eq('id', sessionId)
        .select()
        .single()

      if (error || !data) {
        set({ error: error?.message ?? 'Unable to save this session.' })
        return false
      }

      const updated = data as PomodoroSession
      const sessions = sortByStartDesc(get().sessions.map((session) => (session.id === updated.id ? updated : session)))
      set({ sessions, sessionsCompleted: countCompletedSessions(sessions), error: null })
      await useAuthStore.getState().refreshProfile()
      return true
    },

    deleteSession: async (sessionId) => {
      if (sessionId === get().currentSessionDbId) {
        set({ error: 'This session is still on the timer. Reset the timer before deleting it.' })
        return false
      }

      const { error } = await supabase
        .from('pomodoro_sessions')
        .delete()
        .eq('id', sessionId)

      if (error) {
        set({ error: error.message })
        return false
      }

      const sessions = get().sessions.filter((session) => session.id !== sessionId)
      set({ sessions, sessionsCompleted: countCompletedSessions(sessions), error: null })
      await useAuthStore.getState().refreshProfile()
      return true
    },

    hydrateTimer: () => {
      if (typeof window === 'undefined' || get().hydrated) return
      const serialized = window.localStorage.getItem(TIMER_STORAGE_KEY)
      if (!serialized) {
        set({ hydrated: true })
        return
      }

      try {
        const snapshot = JSON.parse(serialized) as TimerSnapshot
        const remaining = snapshot.isActive && snapshot.targetEndTime
          ? Math.max(0, Math.ceil((snapshot.targetEndTime - Date.now()) / 1000))
          : snapshot.timeRemaining
        const restoredStart = snapshot.startTime ? new Date(snapshot.startTime) : null
        const restoredSegmentStart = snapshot.segmentStartTime
          ? new Date(snapshot.segmentStartTime)
          : restoredStart
        const restoredSegmentRemaining = snapshot.segmentStartRemaining ?? (
          snapshot.currentSessionDbId ? snapshot.focusDuration : null
        )
        const restoredRunStart = snapshot.activeRunStartedAt
          ? new Date(snapshot.activeRunStartedAt)
          : snapshot.isActive
            ? restoredSegmentStart
            : null
        const restoredRunRemaining = snapshot.activeRunStartRemaining ?? (
          snapshot.isActive ? restoredSegmentRemaining : null
        )

        set({
          ...snapshot,
          timeRemaining: remaining,
          startTime: restoredStart,
          segmentStartTime: restoredSegmentStart,
          segmentStartRemaining: restoredSegmentRemaining,
          activeRunStartedAt: restoredRunStart,
          activeRunStartRemaining: restoredRunRemaining,
          hydrated: true,
        })

        // Resume the countdown for a session that was running when the tab was
        // closed. tick() finishes it immediately if its target time has passed,
        // or rolls over to today if it crossed midnight while the tab was shut.
        if (snapshot.isActive) {
          startTicking()
          get().tick()
        }
      } catch {
        clearPersistedTimer()
        set({ hydrated: true })
      }
    },

    updateSettings: (focus, short, long) => {
      set((state) => ({
        focusDuration: focus * 60,
        shortBreakDuration: short * 60,
        longBreakDuration: long * 60,
        timeRemaining: state.mode === 'focus'
          ? focus * 60
          : state.mode === 'shortBreak'
            ? short * 60
            : long * 60,
      }))
      persistTimer(get())
    },

    setMode: (mode) => {
      stopTicking()
      silence()
      set((state) => ({
        mode,
        isActive: false,
        startTime: null,
        currentSessionDbId: null,
        targetEndTime: null,
        segmentStartTime: null,
        segmentStartRemaining: null,
        activeRunStartedAt: null,
        activeRunStartRemaining: null,
        timeRemaining: mode === 'focus'
          ? state.focusDuration
          : mode === 'shortBreak'
            ? state.shortBreakDuration
            : state.longBreakDuration,
      }))
      persistTimer(get())
    },

    setTask: async (taskId) => {
      if (taskId) {
        const task = useTaskStore.getState().tasks.find((item) => item.id === taskId)
        set({ currentTaskId: taskId, currentProjectId: task?.project_id ?? null })
      } else {
        const misc = await useProjectStore.getState().ensureMiscProject()
        set({ currentTaskId: null, currentProjectId: misc?.id ?? null })
      }
      persistTimer(get())
    },

    startTimer: async () => {
      if (rolloverPromise) await rolloverPromise
      silence()
      const state = get()
      let projectId = state.currentProjectId
      let taskId = state.currentTaskId

      if (taskId) {
        const task = useTaskStore.getState().tasks.find((item) => item.id === taskId)
        projectId = task?.project_id ?? null
        if (!task) taskId = null
      }
      if (!projectId) {
        projectId = (await useProjectStore.getState().ensureMiscProject())?.id ?? null
      }
      if (!projectId) {
        set({ error: 'Unable to resolve a project for this focus session.' })
        return false
      }

      const now = new Date()
      const nowIso = now.toISOString()

      // If resuming a paused focus session on a new local calendar day, leave
      // the previous day's row finalized and open a fresh row for today so
      // focus minutes are attributed to the day they actually occurred on.
      const existingSegStart = state.segmentStartTime ?? state.startTime
      const resumingOnNewDay = Boolean(
        state.mode === 'focus'
        && state.currentSessionDbId
        && existingSegStart
        && !isSameLocalDay(existingSegStart, now),
      )

      if (resumingOnNewDay && state.currentSessionDbId) {
        const prevRow = state.sessions.find((session) => session.id === state.currentSessionDbId)
        if (prevRow && prevRow.duration === 0) {
          const { error } = await supabase
            .from('pomodoro_sessions')
            .delete()
            .eq('id', state.currentSessionDbId)
          if (!error) {
            set((current) => ({
              sessions: current.sessions.filter((session) => session.id !== state.currentSessionDbId),
            }))
          }
        }
      }

      if (state.mode === 'focus' && (!state.currentSessionDbId || resumingOnNewDay)) {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return false

        const plannedDuration = Math.max(1, Math.ceil(state.timeRemaining / 60))
        const { data, error } = await supabase
          .from('pomodoro_sessions')
          .insert([{
            user_id: user.id,
            task_id: taskId,
            project_id: projectId,
            duration: 0,
            planned_duration: plannedDuration,
            start_time: nowIso,
            end_time: nowIso,
          }])
          .select()
          .single()

        if (error || !data) {
          set({ error: error?.message ?? 'Unable to start focus session.' })
          return false
        }

        set((current) => ({
          sessions: sortByStartDesc([data as PomodoroSession, ...current.sessions]),
          currentSessionDbId: data.id,
          segmentStartTime: now,
          segmentStartRemaining: current.timeRemaining,
        }))
      }

      set((current) => ({
        isActive: true,
        error: null,
        periodMessage: null,
        currentTaskId: taskId,
        currentProjectId: projectId,
        startTime: current.startTime ?? now,
        activeRunStartedAt: now,
        activeRunStartRemaining: current.timeRemaining,
        targetEndTime: Date.now() + current.timeRemaining * 1000,
      }))
      startTicking()
      persistTimer(get())
      return true
    },

    pauseTimer: async () => {
      if (rolloverPromise) await rolloverPromise
      const state = get()
      stopTicking()
      set({ isActive: false, targetEndTime: null })

      if (state.mode === 'focus' && state.currentSessionDbId && state.isActive) {
        await flushFocusProgress({
          endTime: new Date(),
          finalRemaining: state.timeRemaining,
          isCompletion: false,
          keepAlive: false,
        })
      }
      persistTimer(get())
    },

    resetTimer: async () => {
      if (rolloverPromise) await rolloverPromise
      const state = get()
      stopTicking()
      silence()

      // Only flush if the timer was actively running; a paused session's
      // duration and end_time were already recorded when it was paused.
      if (state.mode === 'focus' && state.currentSessionDbId && state.isActive) {
        await flushFocusProgress({
          endTime: new Date(),
          finalRemaining: state.timeRemaining,
          isCompletion: false,
          keepAlive: false,
        })
      }

      set((current) => ({
        isActive: false,
        timeRemaining: current.mode === 'focus'
          ? current.focusDuration
          : current.mode === 'shortBreak'
            ? current.shortBreakDuration
            : current.longBreakDuration,
        startTime: null,
        currentSessionDbId: null,
        targetEndTime: null,
        segmentStartTime: null,
        segmentStartRemaining: null,
        activeRunStartedAt: null,
        activeRunStartRemaining: null,
      }))
      persistTimer(get())
    },

    tick: () => {
      const state = get()
      if (!state.isActive || !state.targetEndTime) {
        stopTicking()
        return
      }

      const remaining = Math.max(0, Math.ceil((state.targetEndTime - Date.now()) / 1000))
      set({ timeRemaining: remaining })

      if (remaining === 0) {
        void get().completeSession()
        return
      }

      const segStart = state.segmentStartTime ?? state.startTime
      if (state.mode === 'focus' && state.currentSessionDbId && segStart && !isSameLocalDay(segStart, new Date())) {
        triggerMidnightRollover()
      }
    },

    completeSession: async () => {
      if (rolloverPromise) await rolloverPromise
      const state = get()
      const completedMode = state.mode

      // Stop immediately so a re-entrant tick cannot complete the same period twice.
      if (completionInProgress) return completedMode
      completionInProgress = true
      stopTicking()
      set({ isActive: false, targetEndTime: null })

      // Alarm and notification are fired from the store, not the page, so they
      // still reach the user when the period ends on another route. They go
      // first so a slow network write cannot delay them.
      announceCompletion(completedMode)

      try {
        if (completedMode === 'focus' && state.currentSessionDbId) {
          // Use the scheduled end time (clamped to now) so a session that
          // finished while the tab was closed is attributed to when it ended,
          // not when the tab was reopened hours or days later.
          const completionTime = state.targetEndTime
            ? new Date(Math.min(Date.now(), state.targetEndTime))
            : new Date()

          await flushFocusProgress({
            endTime: completionTime,
            finalRemaining: 0,
            isCompletion: true,
            keepAlive: false,
          })
        }

        if (completedMode === 'focus') {
          const completedCount = Math.max(get().sessionsCompleted, state.sessionsCompleted + 1)
          set({
            sessionsCompleted: completedCount,
            mode: completedCount % 4 === 0 ? 'longBreak' : 'shortBreak',
            timeRemaining: completedCount % 4 === 0
              ? state.longBreakDuration
              : state.shortBreakDuration,
            currentSessionDbId: null,
            startTime: null,
            segmentStartTime: null,
            segmentStartRemaining: null,
            activeRunStartedAt: null,
            activeRunStartRemaining: null,
          })
        } else {
          set({
            mode: 'focus',
            timeRemaining: state.focusDuration,
            currentSessionDbId: null,
            startTime: null,
            segmentStartTime: null,
            segmentStartRemaining: null,
            activeRunStartedAt: null,
            activeRunStartRemaining: null,
          })
        }

        persistTimer(get())
        return completedMode
      } finally {
        completionInProgress = false
      }
    },
  }
})
