/** Small inline SVG icon set, drawn to match the game's art. */
export const Icon = {
  Timer: () => (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="13" r="8.5" fill="#ffffff" stroke="#2b3350" strokeWidth="2" />
      <path d="M12 8v5l3 2" stroke="#2b3350" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M9 2h6" stroke="#2b3350" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  Distance: () => (
    <svg viewBox="0 0 24 24">
      <path d="M4 20c2-6 5-9 8-9s6 3 8 9" fill="#9be25f" stroke="#2b3350" strokeWidth="2" />
      <path d="M12 3v8M12 3l5 2.5L12 8" fill="#ff8a3d" stroke="#2b3350" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  ),
  Pause: () => (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <rect x="6" y="5" width="4" height="14" rx="1.5" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1.5" fill="currentColor" />
    </svg>
  ),
  Arrow: ({ dir }: { dir: 'left' | 'right' }) => (
    <svg viewBox="0 0 24 24" style={{ transform: dir === 'left' ? 'scaleX(-1)' : undefined }}>
      <path d="M8 4l9 8-9 8z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  Up: () => (
    <svg viewBox="0 0 24 24">
      <path d="M4 16l8-9 8 9z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  Sprint: () => (
    <svg viewBox="0 0 24 24">
      <path d="M4 7l6 5-6 5M12 7l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};
