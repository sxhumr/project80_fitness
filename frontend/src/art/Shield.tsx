/** The rank shield above the hills, from the Project 80 victory design. */
export function Shield({ label, className = '' }: { label: string; className?: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 34 390 356" className={className}>
      <rect x="0" y="34" width="390" height="356" fill="#FFC233" />
      <g fill="#FFD56F">
        <path d="M195 200 L150 -20 H240Z" />
        <path d="M195 200 L330 -20 H430 V40Z" />
        <path d="M195 200 L60 -20 H-40 V40Z" />
        <path d="M195 200 L420 130 V230Z" />
        <path d="M195 200 L-30 130 V230Z" />
      </g>
      <path d="M0 340 C70 296 140 330 200 312 C270 292 330 320 390 296 V400 H0Z" fill="#E8912B" />
      <path d="M0 376 C90 346 170 372 240 358 C300 346 350 356 390 346 V400 H0Z" fill="#D8501F" />
      <path d="M195 62 L285 94 V190 C285 252 240 290 195 312 C150 290 105 252 105 190 V94Z" fill="#1F1645" />
      <path d="M195 82 L267 108 V190 C267 238 232 270 195 290Z" fill="#432B94" />
      <path d="M195 82 L123 108 V190 C123 238 158 270 195 290Z" fill="#5B3FB8" />
      <path
        d="M132 214 L172 150 L196 188 L214 162 L258 214 C250 240 226 262 195 278 C164 262 140 240 132 214Z"
        fill="#FFFFFF"
      />
      <path d="M172 150 L196 188 L186 206 L172 192 L158 204 L148 188Z" fill="#CFC4F5" />
      <path d="M172 150 V112" stroke="#FFC233" strokeWidth="5" strokeLinecap="round" />
      <path d="M174 113 L204 123 L174 134Z" fill="#F0633A" />
    </svg>
  )
}
