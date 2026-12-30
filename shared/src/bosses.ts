import { strengthScore } from './engine.js'
import { METRIC, type LoggedSession } from './sessions.js'
import type { Performance, PlanId, Week } from './types.js'

export type BossInput = 'walk' | 'intervals' | 'plank' | 'goblet' | 'jog' | 'final' | 'hold'

export interface Boss {
  week: Week
  name: string
  winBy: string
  input: BossInput
  /** The performance metric a win also counts as, so a record and a win in one week pay once. */
  metric?: string
  /** Minutes to walk, or seconds to hold a pose. */
  target?: number
}

export const GOBLET_SQUAT = 'Goblet squats'

/** The bosses and how to beat them are an assumption in the brief, apart from the types of challenge. */
export const BOSSES: Record<Week, Boss> = {
  1: { week: 1, name: 'The Long Walker', winBy: 'A 45-minute outdoor walk', input: 'walk', target: 45 },
  2: {
    week: 2,
    name: 'The Stop-Start',
    winBy: 'Every jog interval of a run, without skipping one',
    input: 'intervals',
  },
  3: {
    week: 3,
    name: 'The Koppie Crusher',
    winBy: 'Beat your plank record',
    input: 'plank',
    metric: METRIC.plank,
  },
  4: {
    week: 4,
    name: 'The Iron Gate',
    winBy: 'Beat your goblet squat record',
    input: 'goblet',
    metric: GOBLET_SQUAT,
  },
  5: {
    week: 5,
    name: 'The Red Line',
    winBy: 'Your longest continuous jog so far',
    input: 'jog',
    metric: METRIC.longestJog,
  },
  6: {
    week: 6,
    name: 'The Final Boss',
    winBy: 'Beat your baseline on at least 3 of: weight, waist, plank, push-ups',
    input: 'final',
  },
}

const YOGA_BOSSES: Record<Week, Boss> = {
  1: { week: 1, name: 'The Long Walker', winBy: 'A 30-minute outdoor walk', input: 'walk', target: 30 },
  2: {
    week: 2,
    name: 'The Swaying Tree',
    winBy: 'Hold tree pose for 30 seconds on each side',
    input: 'hold',
    metric: METRIC.treePose,
    target: 30,
  },
  3: { week: 3, name: 'The Koppie Path', winBy: 'A 45-minute outdoor walk', input: 'walk', target: 45 },
  4: {
    week: 4,
    name: 'The Still Warrior',
    winBy: 'Hold warrior II for 45 seconds on each side',
    input: 'hold',
    metric: METRIC.warrior,
    target: 45,
  },
  5: { week: 5, name: 'The Long Road', winBy: 'A 60-minute outdoor walk', input: 'walk', target: 60 },
  6: {
    week: 6,
    name: 'The Rooted Tree',
    winBy: 'Hold tree pose for 60 seconds on each side',
    input: 'hold',
    metric: METRIC.treePose,
    target: 60,
  },
}

export const bossFor = (week: Week, plan: PlanId): Boss => (plan === 'yoga' ? YOGA_BOSSES : BOSSES)[week]

export const BOSS_SAFETY = 'Stop if anything hurts.'

export type BossAttempt =
  | { type: 'walk'; minutes: number }
  | { type: 'intervals' }
  | { type: 'plank'; seconds: number }
  | { type: 'goblet'; kg: number; reps: number }
  | { type: 'jog'; minutes: number }
  /** Seconds on the weaker side. */
  | { type: 'hold'; seconds: number }
  | { type: 'final'; weight: number; waist: number; plank: number; pushUps: number }

export interface Baseline {
  weight: number
  waist: number
  plank: number
  pushUps: number
}

export interface BossContext {
  /** Every performance so far, derived and stored, before this attempt. */
  performances: Performance[]
  logs: LoggedSession[]
  baseline: Baseline | null
  plan?: PlanId
}

export interface BossVerdict {
  won: boolean
  message: string
  /** Performances the attempt produced. They are saved whether or not the boss falls. */
  performances: { metric: string; value: number }[]
}

const bestOf = (performances: Performance[], metric: string) =>
  performances
    .filter((p) => p.metric === metric)
    .reduce<number | null>((best, p) => (best === null || p.value > best ? p.value : best), null)

export function judgeBoss(week: Week, attempt: BossAttempt, ctx: BossContext): BossVerdict {
  const boss = bossFor(week, ctx.plan ?? 'standard')
  const target = boss.target ?? 0
  if (attempt.type !== boss.input)
    return { won: false, message: `${boss.name} needs a ${boss.input} attempt.`, performances: [] }

  switch (attempt.type) {
    case 'walk': {
      const won = attempt.minutes >= target
      return {
        won,
        message: won ? `You outlasted ${boss.name}.` : `${target - attempt.minutes} more minutes next time.`,
        performances: [],
      }
    }
    case 'hold': {
      const won = attempt.seconds >= target
      return {
        won,
        message: won
          ? `Held for ${attempt.seconds} s on each side.`
          : `${target - attempt.seconds} more seconds next time.`,
        performances: boss.metric ? [{ metric: boss.metric, value: attempt.seconds }] : [],
      }
    }
    case 'intervals': {
      const run = ctx.logs.find(
        (l) => l.status === 'done' && l.id === 'w2-cardio' && l.details?.intervalsSkipped === 0,
      )
      return run
        ? { won: true, message: 'Every interval, no skips.', performances: [] }
        : {
            won: false,
            message: "Finish this week's run with the timer, without skipping an interval.",
            performances: [],
          }
    }
    case 'plank':
    case 'jog': {
      const metric = attempt.type === 'plank' ? METRIC.plank : METRIC.longestJog
      const value = attempt.type === 'plank' ? attempt.seconds : attempt.minutes
      const best = bestOf(ctx.performances, metric)
      const won = best === null ? attempt.type === 'jog' && value > 0 : value > best
      const unit = attempt.type === 'plank' ? 's' : ' min'
      const message = won
        ? `New best: ${value}${unit}.`
        : best === null
          ? 'That sets your baseline. Beat it next time.'
          : `Your record is ${best}${unit}. So close.`
      return { won, message, performances: [{ metric, value }] }
    }
    case 'goblet': {
      const value = strengthScore(attempt.kg, attempt.reps)
      const best = bestOf(ctx.performances, GOBLET_SQUAT)
      const won = best !== null && value > best
      const message = won
        ? 'The Iron Gate is open.'
        : best === null
          ? 'That sets your baseline. Beat it next time.'
          : 'Not past your record yet.'
      return { won, message, performances: [{ metric: GOBLET_SQUAT, value }] }
    }
    case 'final': {
      if (!ctx.baseline)
        return {
          won: false,
          message: 'Save your baseline first, so there is something to beat.',
          performances: [],
        }
      const b = ctx.baseline
      const beaten = [
        attempt.weight < b.weight,
        attempt.waist < b.waist,
        attempt.plank > b.plank,
        attempt.pushUps > b.pushUps,
      ].filter(Boolean).length
      const won = beaten >= 3
      return {
        won,
        message: `You beat your baseline on ${beaten} of 4.`,
        performances: [
          { metric: METRIC.plank, value: attempt.plank },
          { metric: METRIC.pushUps, value: attempt.pushUps },
        ],
      }
    }
  }
}
