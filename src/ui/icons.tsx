/** Minimal line icons (currentColor). */
export const Icon = {
  Pause: () => (
    <svg viewBox="0 0 24 24" width="18" height="18">
      <path d="M9 6v12M15 6v12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  Arrow: ({ dir }: { dir: 'left' | 'right' }) => (
    <svg viewBox="0 0 24 24" style={{ transform: dir === 'left' ? 'scaleX(-1)' : undefined }}>
      <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Up: () => (
    <svg viewBox="0 0 24 24">
      <path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Sprint: () => (
    <svg viewBox="0 0 24 24">
      <path d="M5 6l6 6-6 6M12 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};
