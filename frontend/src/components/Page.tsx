import { useRef, type ReactNode } from 'react'
import { useLogout, useMe } from '../api/queries'
import { useKeyboard } from '../lib/useKeyboard'
import { useScrollMemory } from '../lib/useScrollMemory'
import { TabBar } from './TabBar'

const TONE = {
  light: 'bg-white text-ink',
  warm: 'bg-[#fff6ee] text-ink',
  dark: 'on-dark bg-ink text-white',
} as const

/**
 * The app frame. The shell is fixed to the screen and never scrolls; only the content area does, with its
 * bounce contained. That keeps the tab bar and the demo banner in place when a page is pulled past its end,
 * and stops iPhone Safari from leaving the bar stranded after the keyboard closes.
 * On larger screens it is one phone-width column, centred.
 */
export function Page({
  children,
  className = '',
  tone = 'light',
  nav = false,
}: {
  children: ReactNode
  className?: string
  tone?: keyof typeof TONE
  /** Show the main tab bar. */
  nav?: boolean
}) {
  const scroller = useRef<HTMLElement>(null)
  const readOnly = useMe().data?.readOnly ?? false
  useKeyboard()
  useScrollMemory(scroller)

  return (
    <div className="app-shell fixed inset-0 flex justify-center bg-lilac">
      <div className={`flex h-full w-full max-w-[480px] flex-col ${TONE[tone]}`}>
        {readOnly && <DemoBanner />}
        <main
          ref={scroller}
          className={`app-scroll flex flex-1 flex-col px-safe ${readOnly ? '' : 'pt-safe'} ${className}`}
        >
          {children}
        </main>
        {nav && <TabBar />}
      </div>
    </div>
  )
}

function DemoBanner() {
  const logout = useLogout()
  return (
    <div role="note" className="on-dark pt-safe px-safe shrink-0 bg-ink text-white">
      <div className="flex items-center justify-between gap-3 px-5 py-2 text-[15px]">
        <span>
          <b className="text-gold">Demo, read-only.</b> A fictional player on day 21.
        </span>
        <button
          type="button"
          className="min-h-12 shrink-0 font-semibold text-gold underline"
          onClick={() => logout.mutate()}
        >
          Leave demo
        </button>
      </div>
    </div>
  )
}
