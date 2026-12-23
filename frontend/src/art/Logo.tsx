/**
 * The Project 80 mark: a summit flag over a ridge, inside a rounded badge, with the 40-day trail climbing to
 * it. Original artwork, drawn for this app.
 */
export function LogoMark({ size = 96, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true" className={className}>
      <rect width="96" height="96" rx="26" fill="#1F1645" />
      <path d="M8 80 L34 46 L46 60 L60 40 L88 80 Z" fill="#5B3FB8" />
      <path d="M60 40 L66 48 L60 52 L55 47 Z" fill="#8A62C6" />
      <path
        d="M22 80 C30 74 40 74 44 68 C48 62 54 62 58 56 C60 52 60 48 60 44"
        fill="none"
        stroke="#FFC233"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 7"
      />
      <path d="M60 41 V16" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      <path d="M62 16 L80 22 L62 28 Z" fill="#FFC233" />
    </svg>
  )
}

/** The mark with the wordmark beside it. The name is real text, so it is read out and stays sharp. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <LogoMark size={84} />
      <span className="font-display text-[48px] leading-[0.9] font-extrabold tracking-tight text-ink">
        Project
        <br />
        <span className="text-jacaranda">80</span>
      </span>
    </div>
  )
}
