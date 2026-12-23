import { describe, expect, it } from 'vitest'
import { runSegments } from '@project80/shared'
import { clock, createTimer, elapsedMinutes, longestJog, pause, skip, start, tick } from './timer'

const MIN = 60_000
const level3 = runSegments(3) // 5 warm-up, 7 × (2 jog, 2 walk), 5 cool-down

describe('interval timer', () => {
  it('works out what is left from the clock, so a locked phone does not stop it', () => {
    const t = start(createTimer(level3), 0)
    // The phone sleeps for 9.5 minutes: warm-up (5), jog (2), walk (2), then half a minute into jog 2.
    const later = tick(t, 9.5 * MIN)
    expect(later.index).toBe(3)
    expect(later.segments[later.index]?.kind).toBe('jog')
    expect(clock(later.remainingMs)).toBe('1:30')
    expect(later.finishedJogs).toEqual([2])
  })

  it('stops the clock while paused', () => {
    let t = start(createTimer(level3), 0)
    t = pause(t, 2 * MIN)
    t = tick(t, 60 * MIN)
    expect(clock(t.remainingMs)).toBe('3:00')
    t = start(t, 60 * MIN)
    expect(clock(tick(t, 61 * MIN).remainingMs)).toBe('2:00')
    expect(elapsedMinutes(t, 61 * MIN)).toBe(3)
  })

  it('counts skipped jogs and keeps them out of the longest jog', () => {
    let t = start(createTimer(level3), 0)
    t = skip(t, 1 * MIN) // warm-up
    t = skip(t, 1.5 * MIN) // first jog
    expect(t.skippedJogs).toBe(1)
    expect(longestJog(t)).toBe(0)
  })

  it('finishes after the cool-down', () => {
    const t = tick(start(createTimer(level3), 0), 38 * MIN)
    expect(t.finished).toBe(true)
    expect(longestJog(t)).toBe(2)
    expect(elapsedMinutes(t, 40 * MIN)).toBe(38)
  })
})
