/**
 * Motion tokens: every spring and duration in the app comes from here, so the whole app moves the same way
 * and tuning happens in one place. Springs are used where an animation can be interrupted midway (they carry
 * on from the current position and speed); simple colour and opacity changes stay in CSS.
 */
export const spring = {
  /** Small, quick things: a pill edge leading, a knob. */
  snappy: { type: 'spring', stiffness: 500, damping: 32 },
  /** Larger surfaces settling. */
  soft: { type: 'spring', stiffness: 260, damping: 26 },
  /** A visible overshoot, for celebratory moments only. */
  bouncy: { type: 'spring', stiffness: 420, damping: 16 },
  /** The trailing edge of a gliding pill: slower than the lead, so the pill stretches. */
  trail: { type: 'spring', stiffness: 210, damping: 25 },
  /** The leading edge of a gliding pill. */
  lead: { type: 'spring', stiffness: 520, damping: 36 },
} as const

/** Seconds. */
export const duration = { fast: 0.12, base: 0.2, slow: 0.35 } as const

/** How long a destructive action must be held, in milliseconds. */
export const HOLD_MS = 1400

/** A skeleton only appears if loading takes longer than this, so fast responses never flash. Milliseconds. */
export const SKELETON_DELAY_MS = 150

/** How long the skeleton takes to fade out once the content is in: matches .handoff-out in index.css. */
export const HANDOFF_MS = 400
