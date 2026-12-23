import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
} from 'motion/react'
import { HOLD_MS, duration } from '../../lib/motion'

const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'

/**
 * A button for destructive actions that must be held. A fill grows at a steady rate while it is pressed and
 * drains quickly on release; only a full hold confirms. The timing lives in a timer, not in the animation,
 * so the action fires on time whatever the screen is doing, and the fill only shows it.
 *
 * - Mouse and touch: press and hold. Keyboard: hold Space or Enter.
 * - Screen readers activate buttons with a plain click, which cannot be held, so that click opens a native
 *   confirmation dialog instead.
 * - onConfirm fires once per hold; the button is ready again if the action ends and it is still on screen.
 */
export function HoldToConfirm({
  label,
  accessibleLabel,
  confirmPrompt,
  onConfirm,
  busy = false,
  disabled = false,
  compact = false,
  holdMs = HOLD_MS,
  className = '',
}: {
  /** Visible label, for example "Hold to undo this session". */
  label: string
  /** A fuller name for screen readers when the visible label is short, as in a list of rows. */
  accessibleLabel?: string
  /** The question asked in the dialog for screen-reader and switch users. */
  confirmPrompt: string
  onConfirm: () => void
  busy?: boolean
  disabled?: boolean
  /** A smaller text-style button for use inside lists. */
  compact?: boolean
  holdMs?: number
  className?: string
}) {
  const progress = useMotionValue(0)
  const fill = useRef<AnimationPlaybackControls | null>(null)
  const timer = useRef<number | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [hint, setHint] = useState(false)
  const reduced = useReducedMotion()
  const hintId = useId()
  const wasBusy = useRef(busy)

  // The action finished but the button is still here (for example it failed): allow another hold.
  useEffect(() => {
    if (wasBusy.current && !busy && confirmed) {
      setConfirmed(false)
      progress.jump(0)
    }
    wasBusy.current = busy
  }, [busy, confirmed, progress])

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      fill.current?.stop()
    },
    [],
  )

  const inactive = disabled || busy || confirmed

  const confirm = () => {
    timer.current = null
    setConfirmed(true)
    setHint(false)
    progress.jump(1)
    onConfirm()
  }

  const start = () => {
    if (inactive || timer.current !== null) return
    setHint(false)
    // Continue from wherever the fill is, so a press during the drain picks up where it left off.
    const remaining = holdMs * (1 - progress.get())
    timer.current = window.setTimeout(confirm, remaining)
    fill.current?.stop()
    fill.current = animate(progress, 1, { duration: remaining / 1000, ease: 'linear' })
  }

  const cancel = () => {
    if (timer.current === null) return
    window.clearTimeout(timer.current)
    timer.current = null
    fill.current?.stop()
    fill.current = animate(progress, 0, { duration: reduced ? 0 : duration.slow, ease: 'easeOut' })
    setHint(true)
  }

  const base = compact
    ? 'min-h-12 rounded-xl px-3 text-[15px] font-semibold'
    : 'min-h-12 w-full rounded-2xl px-5 text-[17px] font-bold'
  const tone = confirmed ? 'border-ember bg-ember text-white' : 'border-line bg-white text-ember'

  return (
    <div className={compact ? 'inline-flex flex-col items-end' : 'flex flex-col'}>
      <motion.button
        type="button"
        disabled={inactive}
        aria-label={accessibleLabel}
        aria-describedby={hintId}
        className={`relative overflow-hidden border-2 select-none [-webkit-touch-callout:none] [touch-action:manipulation] disabled:cursor-not-allowed ${base} ${tone} ${disabled ? 'opacity-50' : ''} ${className}`}
        whileTap={inactive ? undefined : { scale: 0.97 }}
        animate={confirmed && !reduced ? { scale: [1, 1.04, 1] } : { scale: 1 }}
        transition={{ duration: duration.base }}
        onPointerDown={(e) => {
          if (e.button === 0) start()
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onBlur={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!isHoldKey(e)) return
          e.preventDefault()
          if (!e.repeat) start()
        }}
        onKeyUp={(e) => {
          if (!isHoldKey(e)) return
          e.preventDefault()
          cancel()
        }}
        onClick={(e) => {
          // detail 0: a click with no pointer or key press behind it, as screen readers send.
          if (e.detail === 0 && !inactive && window.confirm(confirmPrompt)) confirm()
        }}
      >
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 origin-left bg-ember/20"
          style={{ scaleX: progress }}
        />
        <span className="relative">{busy ? 'Working…' : label}</span>
      </motion.button>
      <span id={hintId} className={`mt-1 text-[13px] text-muted ${hint ? '' : 'sr-only'}`} aria-live="polite">
        {hint ? 'Keep holding to confirm.' : 'Press and hold to confirm.'}
      </span>
    </div>
  )
}
