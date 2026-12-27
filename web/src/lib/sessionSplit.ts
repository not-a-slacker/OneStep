export interface DaySlice {
  start: Date
  end: Date
  durationMinutes: number
  /** Exact wall-clock span in milliseconds (inclusive of the midnight boundary). */
  spanMs: number
}

/** Local calendar date key (YYYY-MM-DD), matching date-fns format(d, 'yyyy-MM-dd'). */
export function localDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return localDateKey(a) === localDateKey(b)
}

export function endOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
}

export function startOfNextLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0)
}

/**
 * Splits a continuous focus interval [start, end] across local midnight
 * boundaries and distributes `totalMinutes` across each calendar day using
 * largest-remainder rounding so:
 *  - The per-day durations sum to exactly `totalMinutes`.
 *  - Every day's duration stays within the database's wall-clock validation
 *    limit (`duration <= CEIL(elapsed_minutes) + 1`).
 */
export function splitIntervalByLocalDay(
  start: Date,
  end: Date,
  totalMinutes: number,
): DaySlice[] {
  const safeTotal = Math.max(0, Math.round(totalMinutes))
  if (end.getTime() <= start.getTime()) {
    return [{ start, end: start, durationMinutes: safeTotal, spanMs: 0 }]
  }

  const rawSlices: Array<{ start: Date; end: Date; spanMs: number }> = []
  let cursor = new Date(start.getTime())

  while (cursor.getTime() < end.getTime()) {
    const nextMidnight = startOfNextLocalDay(cursor)
    if (nextMidnight.getTime() >= end.getTime()) {
      const sliceEnd = nextMidnight.getTime() === end.getTime()
        ? endOfLocalDay(cursor)
        : new Date(end.getTime())
      rawSlices.push({
        start: cursor,
        end: sliceEnd,
        spanMs: end.getTime() - cursor.getTime(),
      })
      break
    }

    rawSlices.push({
      start: cursor,
      end: endOfLocalDay(cursor),
      spanMs: nextMidnight.getTime() - cursor.getTime(),
    })
    cursor = nextMidnight
  }

  if (rawSlices.length <= 1) {
    const only = rawSlices[0] ?? { start, end, spanMs: end.getTime() - start.getTime() }
    return [{ ...only, durationMinutes: safeTotal }]
  }

  const totalSpanMs = rawSlices.reduce((sum, slice) => sum + slice.spanMs, 0)
  const allocations = rawSlices.map((slice, index) => {
    const exact = totalSpanMs > 0 ? (slice.spanMs / totalSpanMs) * safeTotal : 0
    // Cap each slice at its ceiling elapsed minutes + 1 (DB validate_pomodoro_session limit).
    const maxAllowed = Math.ceil(slice.spanMs / 60_000) + 1
    const base = Math.min(maxAllowed, Math.floor(exact))
    return {
      index,
      base,
      remainder: exact - Math.floor(exact),
      maxAllowed,
    }
  })

  let remaining = safeTotal - allocations.reduce((sum, item) => sum + item.base, 0)
  const byRemainder = [...allocations].sort((a, b) => b.remainder - a.remainder)

  // Distribute leftover minutes to slices with the largest fractional remainders.
  let guard = 0
  while (remaining > 0 && guard < allocations.length * 2) {
    let distributed = false
    for (const item of byRemainder) {
      if (remaining <= 0) break
      if (item.base < item.maxAllowed) {
        item.base += 1
        remaining -= 1
        distributed = true
      }
    }
    if (!distributed) break
    guard += 1
  }

  return rawSlices.map((slice, index) => ({
    ...slice,
    durationMinutes: allocations[index].base,
  }))
}
