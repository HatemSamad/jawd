import type { Shape } from "@/data/lessons";
// Simple target mouth-shape illustration.
const P: Record<Shape, { rx: number; ry: number; teeth?: boolean; line?: boolean }> = {
  open: { rx: 26, ry: 22 }, round: { rx: 13, ry: 13 }, ishmam: { rx: 12, ry: 11 },
  spread: { rx: 34, ry: 8 }, close: { rx: 30, ry: 0, line: true }, fa: { rx: 26, ry: 5, teeth: true },
};
export default function MouthShape({ shape }: { shape: Shape }) {
  const s = P[shape];
  return (
    <svg viewBox="0 0 100 100" className="h-20 w-20 shrink-0 rounded-2xl bg-gold-soft" role="img" aria-label={`Target mouth shape: ${shape}`}>
      <circle cx="50" cy="50" r="44" fill="var(--color-card)" stroke="var(--color-line)" />
      {s.line ? (
        <path d="M22 62 Q50 70 78 62" stroke="#b8465c" strokeWidth="7" fill="none" strokeLinecap="round" />
      ) : (
        <ellipse cx="50" cy="62" rx={s.rx} ry={Math.max(s.ry, 3)} fill="#5a1f2b" stroke="#b8465c" strokeWidth="6" />
      )}
      {s.teeth && <rect x="36" y="53" width="28" height="7" rx="2" fill="#fff" />}
      <circle cx="35" cy="35" r="4" fill="var(--color-ink)" /><circle cx="65" cy="35" r="4" fill="var(--color-ink)" />
    </svg>
  );
}
