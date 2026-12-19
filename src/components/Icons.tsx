type N = "star" | "fire" | "gem" | "lock" | "home" | "book" | "map" | "mic" | "camera" | "play" | "check" | "x" | "sparkle" | "ear" | "arrow";
const P: Record<N, React.ReactNode> = {
  arrow: <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  star: <path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" />,
  fire: <path fill="currentColor" d="M12 2s5 4.5 5 10a5 5 0 01-10 0c0-2 1-3.5 1-3.5S9 11 11 11c0-4 1-9 1-9z" />,
  gem: <path fill="currentColor" d="M6 3h12l4 6-10 12L2 9z" />,
  lock: <><rect x="5" y="10" width="14" height="10" rx="3" fill="currentColor" /><path d="M8 10V8a4 4 0 018 0v2" stroke="currentColor" strokeWidth="2.5" fill="none" /></>,
  home: <path fill="currentColor" d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />,
  book: <path fill="currentColor" d="M2 5c3-1 6-1 10 1 4-2 7-2 10-1v14c-3-1-6-1-10 1-4-2-7-2-10-1z" />,
  map: <path fill="currentColor" d="M12 22s-7-6-7-12a7 7 0 0114 0c0 6-7 12-7 12zm0-9a3 3 0 100-6 3 3 0 000 6z" />,
  mic: <><rect x="8" y="2" width="8" height="13" rx="4" fill="currentColor" /><path d="M5 11a7 7 0 0014 0M12 18v4" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" /></>,
  camera: <><path fill="currentColor" d="M4 7h3l2-3h6l2 3h3a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2z" /><circle cx="12" cy="13" r="4" fill="#FBF8F1" /></>,
  play: <path fill="currentColor" d="M7 4l13 8-13 8z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  x: <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  sparkle: <path fill="currentColor" d="M12 2c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8z" />,
  ear: <path fill="currentColor" d="M12 2a7 7 0 00-7 7c0 2 1 3 1 5 0 3 2 6 5 6 2 0 3-1.5 3-3 0-2-2-2.5-2-5a3 3 0 016 0h2a7 7 0 00-8-10z" />,
};
export function Icon({ name, className = "h-5 w-5" }: { name: N; className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} aria-hidden>{P[name]}</svg>;
}
