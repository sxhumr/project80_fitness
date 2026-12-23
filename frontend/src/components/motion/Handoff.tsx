import { useEffect, useState, type ReactNode } from 'react'
import { HANDOFF_MS, SKELETON_DELAY_MS } from '../../lib/motion'
import { ErrorState } from '../ui'

type Phase = 'waiting' | 'skeleton' | 'content'

/**
 * Shows a screen's data, a skeleton while it loads, or an error. The skeleton only appears if loading takes
 * longer than a moment, so fast and cached responses never flash it. When the data arrives, the skeleton and
 * the content sit in the same grid cell: the content fades in block by block while the skeleton fades out,
 * so nothing on the screen moves. The fades are CSS, and the reduced-motion rule shortens them to nothing.
 */
export function Handoff<T>({
  data,
  error,
  onRetry,
  skeleton,
  label,
  children,
}: {
  /** The loaded data, or undefined while loading. */
  data: T | undefined
  error: unknown
  onRetry: () => void
  /** Placeholder shaped like the content, built from Bone blocks. */
  skeleton: ReactNode
  /** What is loading, for screen readers: "Loading {label}". */
  label: string
  children: (data: T) => ReactNode
}) {
  const loading = data === undefined
  const [phase, setPhase] = useState<Phase>(loading ? 'waiting' : 'content')

  useEffect(() => {
    if (loading && phase !== 'skeleton') {
      const timer = window.setTimeout(() => setPhase('skeleton'), SKELETON_DELAY_MS)
      return () => window.clearTimeout(timer)
    }
    if (!loading && phase === 'skeleton') {
      // Remove the faded skeleton on a timer rather than on animationend, which never fires for an element
      // that is hidden or when animations are off.
      const timer = window.setTimeout(() => setPhase('content'), HANDOFF_MS)
      return () => window.clearTimeout(timer)
    }
  }, [loading, phase])

  if (loading && error !== null && error !== undefined) return <ErrorState error={error} onRetry={onRetry} />

  if (loading) {
    return (
      <div className="flex flex-1 flex-col" aria-busy="true" aria-label={`Loading ${label}`} role="status">
        {phase === 'skeleton' && <div aria-hidden="true">{skeleton}</div>}
      </div>
    )
  }

  if (phase !== 'skeleton') return <>{children(data)}</>

  // The handoff: both layers in one cell, the skeleton removed once its fade has ended.
  return (
    <div className="grid flex-1">
      <div className="handoff-in flex flex-col [grid-area:1/1]">{children(data)}</div>
      <div aria-hidden="true" className="handoff-out pointer-events-none [grid-area:1/1]">
        {skeleton}
      </div>
    </div>
  )
}

/** One placeholder block. Size it with classes to match the content it stands in for. */
export function Bone({
  className = '',
  dark = false,
  height,
}: {
  className?: string
  dark?: boolean
  /** A fixed height in px, for blocks whose real height depends on the data. */
  height?: number
}) {
  return (
    <span
      aria-hidden="true"
      className={`block ${dark ? 'bone-dark' : 'bone'} ${className}`}
      style={height === undefined ? undefined : { height }}
    />
  )
}
