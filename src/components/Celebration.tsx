"use client";
// Level complete, modelled on Duolingo / Mimo / Uxcel finish screens (Mobbin): stars pop in one by one with a
// rising ping, three stat cards with a performance word, XP counts up, and a "N in a row" streak chip.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { Icon } from "@/components/Icons";
import { sfx } from "@/lib/sfx";

const COLORS = ["#ffc83d", "#ff4fa0", "#3ee0a1", "#3ec8ff", "#c9b8ff", "#ff8a3d"];
export default function Celebration({ stars, title, rows, onRetry, nextHref, children, row = 0 }: {
  stars: number; title?: string; rows: { label: string; value: string }[]; onRetry: () => void; nextHref?: string; children?: React.ReactNode; row?: number;
}) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const head = title ?? (stars === 3 ? (ar ? "ممتاز! ما شاء الله" : "Amazing! Ma sha Allah") : stars === 2 ? (ar ? "رائع، أحسنت!" : "Great job!") : (ar ? "بداية جيدة!" : "Good start!"));
  const word = stars === 3 ? (ar ? "مثالي" : "PERFECT") : stars === 2 ? (ar ? "رائع" : "GREAT") : (ar ? "جيد" : "GOOD");
  const xpRow = rows.find((r) => r.label === "XP");
  const xpTarget = xpRow ? parseInt(xpRow.value.replace(/\D/g, "")) || 0 : 0;
  const [shown, setShown] = useState(0);
  const [xp, setXp] = useState(0);
  useEffect(() => {
    const ts: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= stars; i++) ts.push(setTimeout(() => { setShown(i); sfx.star(i - 1); }, 250 + i * 320));
    const t0 = 250 + stars * 320 + 200, steps = 14;
    for (let k = 1; k <= steps; k++) ts.push(setTimeout(() => { setXp(Math.round((xpTarget * k) / steps)); if (k % 3 === 0) sfx.tick(); }, t0 + k * 45));
    return () => ts.forEach(clearTimeout);
  }, [stars, xpTarget]);
  const cards = [
    { label: ar ? "النقاط" : "TOTAL XP", value: `+${xp}`, color: "#ffc83d", icon: "gem" as const },
    { label: word, value: rows[0]?.value ?? "", color: "#3ee0a1", icon: "check" as const },
    { label: (rows[1]?.label ?? "").toUpperCase(), value: rows[1]?.value ?? "", color: "#3ec8ff", icon: "star" as const },
  ];
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#0b022a]/80 p-4 backdrop-blur-sm">
      <div className="rays" aria-hidden />
      {stars >= 2 && <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        {Array.from({ length: 36 }).map((_, i) => <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 6], animationDelay: `${0.4 + (i % 12) * 0.07}s`, animationDuration: `${1.8 + (i % 5) * 0.3}s` }} />)}
      </div>}
      <div className="hero pop relative w-full max-w-md p-6 text-center">
        <div className="flex justify-center gap-2" aria-label={`${stars} of 3 stars`}>
          {[1, 2, 3].map((i) => (
            <span key={i} className={i <= shown ? "pop" : ""}>
              <Icon name="star" className={`${i === 2 ? "-mt-3 h-20 w-20" : "h-14 w-14"} transition-colors duration-200 ${i <= shown ? "text-sun drop-shadow-[0_4px_0_#c98a00]" : "text-white/20"}`} />
            </span>
          ))}
        </div>
        <h2 className="mt-2 text-3xl font-extrabold">{head}</h2>
        {row >= 2 && <p className="pop mx-auto mt-2 flex w-fit items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-sm font-extrabold text-sun"><Icon name="fire" className="h-4 w-4" />{ar ? `${row} على التوالي!` : `${row} in a row!`}</p>}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {cards.map((c) => (
            <div key={c.label} className="overflow-hidden rounded-2xl border-2 text-center" style={{ borderColor: c.color }}>
              <div className="truncate px-1 py-1 text-[11px] font-extrabold tracking-wide text-night" style={{ background: c.color }}>{c.label}</div>
              <div className="flex min-h-[52px] items-center justify-center gap-1 bg-black/20 px-1 py-2 text-sm font-extrabold sm:text-base"><span style={{ color: c.color }}><Icon name={c.icon} className="h-4 w-4 shrink-0" /></span><span className="truncate">{c.value}</span></div>
            </div>
          ))}
        </div>
        {children}
        <div className="mt-5 grid gap-2">
          {nextHref && <Link href={nextHref} className="btn btn-sun w-full text-lg">{ar ? "المستوى التالي" : "Next level"} →</Link>}
          <div className="flex gap-2">
            <button onClick={onRetry} className="btn btn-glass flex-1">{ar ? "أعد المحاولة" : "Try again"}</button>
            <Link href="/" className="btn btn-glass flex-1">{ar ? "المسار" : "Path"}</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
