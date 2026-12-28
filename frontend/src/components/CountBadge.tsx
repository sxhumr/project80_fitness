/** A small count on a tab or button. Position it from the parent. */
export function CountBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span
      className={`absolute flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[12px] leading-none font-bold text-white ${className}`}
    >
      <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
      <span className="sr-only">, {count} new</span>
    </span>
  )
}
