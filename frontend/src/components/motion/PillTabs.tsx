import { useLayoutEffect, useRef } from 'react'
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { spring } from '../../lib/motion'
import { CountBadge } from '../CountBadge'

/** Where the pill's edges belong for an option, measured in from the control's own edges. */
function edgesOf(box: HTMLElement | null, el: HTMLElement | undefined): { l: number; r: number } | null {
  return box && el ? { l: el.offsetLeft, r: box.clientWidth - el.offsetLeft - el.offsetWidth } : null
}

export interface PillOption<T extends string> {
  value: T
  label: string
  /** A count of new things behind this option. */
  badge?: number
}

/**
 * A segmented control whose highlight glides between options. Its two edges move on separate springs: the
 * edge heading towards the new option leads and the other trails, so the pill stretches across the gap and
 * then catches up. Springs carry on from the current position and speed, so a tap mid-glide redirects it
 * without a jump.
 *
 * It is a group of toggle buttons (aria-pressed), the right pattern for a choice or filter. Options that
 * each reveal their own panel would need the full tabs pattern instead.
 */
export function PillTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  /** Names the group for screen readers. */
  label: string
  options: readonly PillOption<T>[]
  /** The selected option, or null when nothing is chosen yet. */
  value: T | null
  onChange: (next: T) => void
  disabled?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const items = useRef(new Map<T, HTMLButtonElement>())
  const left = useMotionValue(0)
  const right = useMotionValue(0)
  const placed = useRef(false)
  const current = useRef(value)
  const reduced = useReducedMotion()

  // Move the pill when the choice changes: no animation the first time, a two-edge glide after that.
  useLayoutEffect(() => {
    current.current = value
    const target = edgesOf(root.current, value === null ? undefined : items.current.get(value))
    if (!target) {
      placed.current = false
      return
    }
    if (!placed.current || reduced) {
      left.jump(target.l)
      right.jump(target.r)
      placed.current = true
      return
    }
    const forward = target.l > left.get()
    void animate(left, target.l, forward ? spring.trail : spring.lead)
    void animate(right, target.r, forward ? spring.lead : spring.trail)
  }, [value, reduced, left, right])

  // Keep the pill aligned when the control's width changes, without disturbing a glide in progress.
  // A ResizeObserver reports once as soon as it starts observing, so only a real width change re-places it.
  useLayoutEffect(() => {
    const box = root.current
    if (!box) return
    let width = box.clientWidth
    const resized = () => {
      if (box.clientWidth === width) return
      width = box.clientWidth
      const option = current.current
      const target = edgesOf(box, option === null ? undefined : items.current.get(option))
      if (target) {
        left.jump(target.l)
        right.jump(target.r)
      }
    }
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', resized)
      return () => window.removeEventListener('resize', resized)
    }
    const observer = new ResizeObserver(resized)
    observer.observe(box)
    return () => observer.disconnect()
  }, [left, right])

  return (
    <div ref={root} role="group" aria-label={label} className="relative flex rounded-2xl bg-lilac p-1">
      <motion.span
        aria-hidden="true"
        className="absolute top-1 bottom-1 rounded-xl bg-jacaranda"
        style={{ left, right, opacity: value === null ? 0 : 1 }}
      />
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            ref={(node) => {
              if (node) items.current.set(option.value, node)
              else items.current.delete(option.value)
            }}
            onClick={() => onChange(option.value)}
            className={`relative min-h-12 flex-1 rounded-xl px-3 text-[16px] font-semibold transition-colors duration-200 disabled:opacity-50 ${
              selected ? 'text-white' : 'text-ink'
            }`}
          >
            {option.label}
            <CountBadge count={option.badge ?? 0} className="-top-1 -right-0.5" />
          </button>
        )
      })}
    </div>
  )
}
