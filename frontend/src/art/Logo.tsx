import logoUrl from './project80-logo.svg'

/** The Project 80 logo: the "PROJECT" wordmark over the "80" mark, with a summit in the zero. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <img
      src={logoUrl}
      alt="Project 80"
      width={340}
      height={336}
      className={`h-auto w-[200px] ${className}`}
    />
  )
}
