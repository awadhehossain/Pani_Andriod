export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/** A tumbler whose water stands at today's share of the goal (see setLevel). */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <clipPath id="logo-in">
          <path d="M9.2 7.5h21.6l-2.3 24.200a2.6 2.6 0 0 1-2.6 2.300H14.100a2.6 2.6 0 0 1-2.6-2.300Z" />
        </clipPath>
        <linearGradient id="logo-w" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fe3ff" />
          <stop offset="1" stopColor="#0a7fc4" />
        </linearGradient>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <path d="M7 5h26l-2.7 27.200a4.5 4.5 0 0 1-4.5 4H14.200a4.5 4.5 0 0 1-4.5-4Z" fill="url(#logo-g)" className="logo-glass" />
      <g clipPath="url(#logo-in)">
        <g className="logo-level">
          <path className="logo-wave" d="M-20 9c5-3 10-3 15 0s10 3 15 0 10-3 15 0 10 3 15 0 10-3 15 0 10 3 15 0v40H-20Z" fill="url(#logo-w)" />
        </g>
      </g>
      <path d="M12.5 9.500l1.7 20" stroke="#fff" strokeOpacity=".85" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
