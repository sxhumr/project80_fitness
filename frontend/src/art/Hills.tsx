/** The jacaranda hills with the campaign flag, from the Project 80 design. Decorative only. */
export function Hills({
  className = '',
  align = 'xMidYMax slice',
}: {
  className?: string
  /** How the 390 × 304 artwork fills a different shape; "xMidYMid slice" crops evenly top and bottom. */
  align?: string
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 390 304" preserveAspectRatio={align} className={className}>
      <defs>
        <linearGradient id="p80-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF9A76" />
          <stop offset="1" stopColor="#FFD39A" />
        </linearGradient>
      </defs>
      <rect width="390" height="304" fill="url(#p80-sky)" />
      <circle cx="292" cy="142" r="46" fill="#FFF0C2" />
      <path
        d="M0 176 C50 150 82 168 120 150 C170 126 206 168 252 158 C300 146 340 164 390 140 V304 H0Z"
        fill="#C98BC0"
      />
      <path
        d="M0 214 C44 190 92 206 138 184 C176 166 200 178 238 196 C286 218 330 186 390 194 V304 H0Z"
        fill="#8A62C6"
      />
      <path
        d="M138 184 C176 166 200 178 238 196 C218 200 206 214 196 232 C184 212 164 196 138 184Z"
        fill="#7450B4"
      />
      <path d="M0 252 C70 220 130 244 196 232 C262 220 320 236 390 218 V304 H0Z" fill="#5B3FB8" />
      <path
        d="M150 304 C176 280 250 280 236 262 C224 248 176 254 184 240 C190 228 212 224 206 208 C202 198 188 194 182 176"
        fill="none"
        stroke="#FFE3B3"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path d="M182 176 V134" stroke="#1F1645" strokeWidth="4" strokeLinecap="round" />
      <path d="M184 136 L214 145 L184 156Z" fill="#D8401F" />
      <path d="M52 262 V214" stroke="#1F1645" strokeWidth="5" />
      <path
        d="M10 212 C16 194 36 190 52 192 C70 188 92 196 98 212 C76 206 64 214 52 212 C40 216 26 206 10 212Z"
        fill="#1F1645"
      />
      <circle cx="205" cy="212" r="10" fill="#FFFFFF" />
      <circle cx="205" cy="212" r="6" fill="#D8401F" />
    </svg>
  )
}
