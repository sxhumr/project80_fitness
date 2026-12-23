import type { RunSegment } from '@project80/shared'

/**
 * Interval timer state. It stores when the current interval ends, not a countdown, so what is left is
 * always worked out from the clock: it cannot drift, and it stays right after the phone locks.
 * Every function is pure: it takes the state and the time, and returns the next state.
 */
export interface TimerState {
  segments: RunSegment[]
  index: number
  /** Epoch ms when the current segment ends, while running. */
  endsAt: number | null
  /** Ms left in the current segment while paused (or before the start). */
  remainingMs: number
  /** Ms spent running in segments already behind us, plus the current one up to the last pause. */
  elapsedMs: number
  /** When the current running stretch began, for elapsed time. */
  runningSince: number | null
  skippedJogs: number
  /** Minutes of each jog finished without skipping. */
  finishedJogs: number[]
  finished: boolean
}

const ms = (minutes: number) => minutes * 60_000

export function createTimer(segments: RunSegment[]): TimerState {
  return {
    segments,
    index: 0,
    endsAt: null,
    remainingMs: ms(segments[0]?.minutes ?? 0),
    elapsedMs: 0,
    runningSince: null,
    skippedJogs: 0,
    finishedJogs: [],
    finished: segments.length === 0,
  }
}

export const isRunning = (s: TimerState) => s.endsAt !== null

/** Moves past every segment whose end time has passed, carrying overflow into the next one. */
export function tick(s: TimerState, now: number): TimerState {
  let state = s
  while (state.endsAt !== null && now >= state.endsAt && !state.finished) {
    const seg = state.segments[state.index]
    const finishedJogs = seg?.kind === 'jog' ? [...state.finishedJogs, seg.minutes] : state.finishedJogs
    const nextIndex = state.index + 1
    if (nextIndex >= state.segments.length) {
      return {
        ...state,
        finishedJogs,
        index: state.segments.length - 1,
        endsAt: null,
        remainingMs: 0,
        elapsedMs: state.elapsedMs + (state.endsAt - (state.runningSince ?? state.endsAt)),
        runningSince: null,
        finished: true,
      }
    }
    const endsAt = state.endsAt + ms(state.segments[nextIndex]?.minutes ?? 0)
    state = { ...state, finishedJogs, index: nextIndex, endsAt, remainingMs: endsAt - now }
  }
  return state.endsAt === null ? state : { ...state, remainingMs: Math.max(0, state.endsAt - now) }
}

export function start(s: TimerState, now: number): TimerState {
  if (s.finished || s.endsAt !== null) return s
  return { ...s, endsAt: now + s.remainingMs, runningSince: now }
}

export function pause(s: TimerState, now: number): TimerState {
  const t = tick(s, now)
  if (t.endsAt === null) return t
  return {
    ...t,
    endsAt: null,
    remainingMs: t.endsAt - now,
    elapsedMs: t.elapsedMs + (now - (t.runningSince ?? now)),
    runningSince: null,
  }
}

/** Skips the current segment. A skipped jog counts against "every interval without skipping". */
export function skip(s: TimerState, now: number): TimerState {
  const t = tick(s, now)
  if (t.finished) return t
  const seg = t.segments[t.index]
  const skippedJogs = t.skippedJogs + (seg?.kind === 'jog' ? 1 : 0)
  const running = t.endsAt !== null
  const elapsedMs = running ? t.elapsedMs + (now - (t.runningSince ?? now)) : t.elapsedMs
  const nextIndex = t.index + 1
  if (nextIndex >= t.segments.length) {
    return { ...t, skippedJogs, elapsedMs, endsAt: null, runningSince: null, remainingMs: 0, finished: true }
  }
  const remainingMs = ms(t.segments[nextIndex]?.minutes ?? 0)
  return {
    ...t,
    index: nextIndex,
    skippedJogs,
    elapsedMs,
    remainingMs,
    endsAt: running ? now + remainingMs : null,
    runningSince: running ? now : null,
  }
}

/** Minutes spent running so far, rounded. */
export function elapsedMinutes(s: TimerState, now: number): number {
  const live = s.runningSince !== null ? now - s.runningSince : 0
  return Math.round((s.elapsedMs + live) / 60_000)
}

export const longestJog = (s: TimerState) => Math.max(0, ...s.finishedJogs)

export function clock(msLeft: number): string {
  const total = Math.ceil(msLeft / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
