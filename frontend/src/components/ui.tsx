import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'
import { errorMessage } from '../api/client'

type Variant = 'gold' | 'ink' | 'ghost' | 'danger'

const VARIANT: Record<Variant, string> = {
  gold: 'bg-gold text-ink hover:bg-[#ffd56f]',
  ink: 'bg-ink text-white hover:bg-jacaranda-deep',
  ghost: 'bg-white text-jacaranda border-2 border-line hover:border-jacaranda',
  danger: 'bg-white text-ember border-2 border-line hover:border-ember',
}

const base =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[17px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50'

export function Button({
  variant = 'gold',
  className = '',
  busy = false,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type="button"
      className={`${base} ${VARIANT[variant]} ${className}`}
      aria-busy={busy || undefined}
      {...rest}
      disabled={rest.disabled || busy}
    >
      {busy ? 'Saving…' : children}
    </button>
  )
}

export function ButtonLink({
  to,
  variant = 'gold',
  className = '',
  children,
}: {
  to: string
  variant?: Variant
  className?: string
  children: ReactNode
}) {
  return (
    <Link to={to} className={`${base} ${VARIANT[variant]} no-underline ${className}`}>
      {children}
    </Link>
  )
}

export function Card({
  children,
  className = '',
  dark = false,
}: {
  children: ReactNode
  className?: string
  dark?: boolean
}) {
  return (
    <section
      className={`rounded-[20px] p-[18px] ${dark ? 'on-dark bg-ink text-white' : 'border border-line bg-white'} ${className}`}
    >
      {children}
    </section>
  )
}

export function H1({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h1 className={`font-display text-[40px] leading-none font-extrabold ${className}`}>{children}</h1>
}

export function H2({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`font-display text-[26px] leading-tight font-bold ${className}`}>{children}</h2>
}

const TONE = {
  light: 'bg-white text-ink',
  warm: 'bg-[#fff6ee] text-ink',
  dark: 'on-dark bg-ink text-white',
} as const

/** The page frame: one phone-width column, centred on larger screens. */
export function Page({
  children,
  className = '',
  tone = 'light',
}: {
  children: ReactNode
  className?: string
  tone?: keyof typeof TONE
}) {
  return (
    <main
      className={`pt-safe mx-auto flex min-h-dvh w-full max-w-[480px] flex-col ${TONE[tone]} ${className}`}
    >
      {children}
    </main>
  )
}

export function TopBar({
  back = '/',
  backLabel = 'Back',
  label,
  dark = false,
}: {
  back?: string
  backLabel?: string
  label?: string
  dark?: boolean
}) {
  return (
    <div className="flex items-center justify-between px-5 pt-4">
      <Link
        to={back}
        className={`-ml-2 inline-flex min-h-12 min-w-12 items-center px-2 text-[16px] font-semibold ${dark ? 'text-gold' : 'text-jacaranda'}`}
      >
        ← {backLabel}
      </Link>
      {label && (
        <span className={`text-[15px] font-semibold ${dark ? 'text-[#cfc4f5]' : 'text-muted'}`}>{label}</span>
      )}
    </div>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex flex-1 items-center justify-center p-10 text-[16px] text-muted">
      <span
        className="mr-3 inline-block h-5 w-5 animate-spin rounded-full border-[3px] border-line border-t-jacaranda"
        aria-hidden="true"
      />
      {label}…
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="m-5 rounded-[20px] border-2 border-ember/30 bg-white p-5">
      <p className="font-display text-[24px] font-bold text-ember">That didn't load</p>
      <p className="mt-1 text-[16px] text-muted">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="ghost" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[20px] border-2 border-dashed border-line p-5 text-center">
      <p className="font-display text-[22px] font-bold">{title}</p>
      {children && <div className="mt-1 text-[15px] text-muted">{children}</div>}
    </div>
  )
}

/** A form error or success line that screen readers announce. */
export function Status({ kind, children }: { kind: 'error' | 'ok'; children: ReactNode }) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={`text-[15px] font-semibold ${kind === 'error' ? 'text-ember' : 'text-jacaranda'}`}
    >
      {children}
    </p>
  )
}

export function Field({
  label,
  hint,
  id,
  className = '',
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; id: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-[15px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-1 block min-h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-[17px] focus:border-jacaranda"
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-[14px] text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  unit,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  unit?: string
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100))
  return (
    <div className="flex-1 rounded-2xl bg-lilac p-3 text-center">
      <div className="text-[14px] font-semibold text-muted">{label}</div>
      <div className="font-display text-[36px] leading-tight font-extrabold" aria-live="polite">
        {value}
        {unit && <span className="text-[18px]"> {unit}</span>}
      </div>
      <div className="mt-1 flex justify-center gap-2">
        <button
          type="button"
          aria-label={`Less ${label}`}
          className="h-12 w-12 rounded-xl bg-white text-[24px] font-bold text-jacaranda"
          onClick={() => onChange(clamp(value - step))}
        >
          −
        </button>
        <button
          type="button"
          aria-label={`More ${label}`}
          className="h-12 w-12 rounded-xl bg-white text-[24px] font-bold text-jacaranda"
          onClick={() => onChange(clamp(value + step))}
        >
          +
        </button>
      </div>
    </div>
  )
}

export function XpBar({
  name,
  xp,
  next,
  toNext,
  progress,
}: {
  name: string
  xp: number
  next: { name: string } | null
  toNext: number
  progress: number
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="font-display text-[24px] leading-none font-bold">
          {name}, {xp} XP
        </span>
        <span className="text-[14px] text-muted">{next ? `${toNext} to ${next.name}` : 'Top rank'}</span>
      </div>
      <div
        className="mt-2 h-3 overflow-hidden rounded-full bg-lilac"
        role="progressbar"
        aria-label="Progress to the next rank"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-3 bg-gold" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
    </div>
  )
}
