import type { ReactNode } from 'react'
import { Link } from 'react-router'

const chevron = (
  <svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 text-jacaranda"
  >
    <path d="m9 6 6 6-6 6" />
  </svg>
)

const lock = (
  <svg
    aria-hidden="true"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0"
  >
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
)

/**
 * A row that opens a screen. It looks like a card with an outline and a chevron, and darkens while pressed,
 * so it reads as tappable on a phone without relying on hover.
 */
export function TapCard({ to, children, aside }: { to: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Link
      to={to}
      className="pressable flex min-h-14 items-center gap-3 rounded-2xl border-2 border-line bg-white px-4 py-2 text-[16px] active:border-jacaranda active:bg-lilac"
    >
      <span className="min-w-0 flex-1">{children}</span>
      {aside}
      {chevron}
    </Link>
  )
}

/** A row that cannot be opened yet: no outline card, no chevron, muted, with a lock and why. */
export function LockedRow({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-2xl border-2 border-dashed border-line/80 px-4 py-2 text-[16px] text-muted">
      {lock}
      <span className="min-w-0 flex-1">{children}</span>
      {aside}
    </div>
  )
}
