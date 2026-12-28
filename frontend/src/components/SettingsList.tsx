import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { spring } from '../lib/motion'

/** A titled group of settings rows. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="px-1 text-[14px] font-semibold text-muted">{title}</h2>
      <ul className="mt-1.5 divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-white">
        {children}
      </ul>
    </section>
  )
}

const ROW =
  'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-[17px] font-semibold focus-visible:-outline-offset-2'

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      className="shrink-0 text-jacaranda"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

/** A row that opens a page. The value is the setting as it stands now. */
export function SettingsLink({
  to,
  icon,
  label,
  value,
}: {
  to: string
  icon: ReactNode
  label: string
  value?: string
}) {
  return (
    <li>
      <Link to={to} className={`${ROW} active:bg-lilac`}>
        <Icon>{icon}</Icon>
        <span className="shrink-0">{label}</span>
        <span className="min-w-0 flex-1 truncate text-right text-[15px] font-normal text-muted">{value}</span>
        <svg
          aria-hidden="true"
          className="shrink-0 text-muted"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 5 7 7-7 7" />
        </svg>
      </Link>
    </li>
  )
}

/** An on/off setting that saves at once. The whole row is the switch, so it is easy to hit. */
export function SettingsSwitch({
  icon,
  label,
  checked,
  onChange,
  disabled = false,
}: {
  icon: ReactNode
  label: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}) {
  return (
    <li>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`${ROW} active:bg-lilac disabled:opacity-50`}
      >
        <Icon>{icon}</Icon>
        <span className="min-w-0 flex-1">{label}</span>
        <span
          aria-hidden="true"
          className={`flex h-8 w-13 shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${checked ? 'bg-jacaranda' : 'bg-muted'}`}
        >
          <motion.span
            className="h-6 w-6 rounded-full bg-white"
            initial={false}
            animate={{ x: checked ? 20 : 0 }}
            transition={spring.snappy}
          />
        </span>
      </button>
    </li>
  )
}

/** A row that does something straight away. */
export function SettingsAction({
  icon,
  label,
  busy,
  onClick,
}: {
  icon: ReactNode
  label: string
  busy: boolean
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={onClick}
        className={`${ROW} active:bg-lilac disabled:opacity-50`}
      >
        <Icon>{icon}</Icon>
        {label}
      </button>
    </li>
  )
}
