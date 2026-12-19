"use client";
// Full-screen level-complete celebration: spinning rays, confetti, popping stars, XP and stats.
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { Icon } from "@/components/Icons";

const COLORS = ["#ffc83d", "#ff4fa0", "#3ee0a1", "#3ec8ff", "#c9b8ff", "#ff8a3d"];
export default function Celebration({ stars, title, rows, onRetry, nextHref, children }: {
  stars: number; title?: string; rows: { label: string; value: string }[]; onRetry: () => void; nextHref?: string; children?: React.ReactNode;
}) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const head = title ?? (stars === 3 ? (ar ? "ممتاز! ما شاء الله" : "Amazing! Ma sha Allah") : stars === 2 ? (ar ? "رائع، أحسنت!" : "Great job!") : (ar ? "بداية جيدة!" : "Good start!"));
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#14053f]/85 p-4 backdrop-blur-sm">
      <div className="rays" aria-hidden />
      {stars >= 2 && <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        {Array.from({ length: 48 }).map((_, i) => <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 6], animationDelay: `${(i % 12) * 0.07}s`, animationDuration: `${1.6 + (i % 5) * 0.3}s` }} />)}
      </div>}
      <div className="hero pop relative w-full max-w-md p-6 text-center">
        <img src="/logo.png" alt="" className="float mx-auto -mt-2 h-20 w-20 rounded-3xl shadow-[0_6px_0_#2a0b78]" />
        <div className="mt-3 flex justify-center gap-2">
          {[1, 2, 3].map((i) => (
            <span key={i} className="pop" style={{ animationDelay: `${0.25 + i * 0.18}s` }}>
              <Icon name="star" className={`${i === 2 ? "h-20 w-20 -mt-3" : "h-14 w-14"} ${i <= stars ? "text-sun drop-shadow-[0_4px_0_#c98a00]" : "text-white/20"}`} />
            </span>
          ))}
        </div>
        <h2 className="mt-2 text-3xl font-extrabold">{head}</h2>
        <div className="mt-4 grid gap-2">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between rounded-2xl bg-white/12 px-4 py-2.5 font-bold">
              <span className="text-lilac">{r.label}</span><span>{r.value}</span>
            </div>
          ))}
        </div>
        {children}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button onClick={onRetry} className="btn btn-glass">{ar ? "أعد المحاولة" : "Try again"}</button>
          {nextHref && <Link href={nextHref} className="btn btn-sun">{ar ? "التالي" : "Next level"} →</Link>}
          <Link href="/" className="btn btn-glass">{ar ? "المسار" : "Path"}</Link>
        </div>
      </div>
    </div>
  );
}
