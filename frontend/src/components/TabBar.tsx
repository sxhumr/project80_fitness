import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { useUnreadCount } from '../api/queries'
import { CountBadge } from './CountBadge'

const icon = (d: ReactNode) => (
  <svg
    aria-hidden="true"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {d}
  </svg>
)

const TABS = [
  { to: '/', label: 'Today', icon: icon(<path d="M5 21V4l13 4-13 5" />) },
  { to: '/campaign', label: 'Campaign', icon: icon(<path d="M2 20 9 7l4 7 3-4 6 10Z" />) },
  { to: '/progress', label: 'Progress', icon: icon(<path d="M3 6l6 6 4-3 8 9M21 12v6h-6" />) },
  {
    to: '/settings',
    label: 'Settings',
    icon: icon(
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>,
    ),
  },
]

export function TabBar() {
  const unread = useUnreadCount(30_000)
  return (
    <nav
      aria-label="Main"
      className="tabbar pb-safe px-safe grid shrink-0 grid-cols-4 border-t border-line bg-white select-none"
    >
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.to === '/'}
          className={({ isActive }) =>
            `pressable relative flex min-h-[64px] flex-col items-center justify-center gap-1 text-[13px] font-semibold ${isActive ? 'text-jacaranda' : 'text-muted'}`
          }
        >
          {t.icon}
          {t.label}
          {t.to === '/' && <CountBadge count={unread} className="top-1.5 left-1/2 ml-1.5" />}
        </NavLink>
      ))}
    </nav>
  )
}
