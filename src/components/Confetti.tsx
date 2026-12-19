"use client";
// Lightweight CSS confetti for a 3-star result.
const COLORS = ["#d9a23a", "#1f6f5c", "#b8465c", "#6b5bb5", "#4fbf9f"];
export default function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 36 }).map((_, i) => (
        <span key={i} className="confetti" style={{
          left: `${(i * 97) % 100}%`, background: COLORS[i % COLORS.length],
          animationDelay: `${(i % 9) * 0.08}s`, animationDuration: `${1.4 + (i % 5) * 0.25}s`,
          transform: `rotate(${i * 37}deg)`,
        }} />
      ))}
    </div>
  );
}

export function StatRows({ rows }: { rows: { icon: string; label: string; value: string }[] }) {
  return (
    <div className="mt-4 grid gap-2 text-start">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between rounded-xl border border-line bg-card px-4 py-2.5 text-ink">
          <span className="flex items-center gap-2 text-muted"><span aria-hidden>{r.icon}</span>{r.label}</span>
          <span className="font-bold">{r.value}</span>
        </div>
      ))}
    </div>
  );
}
