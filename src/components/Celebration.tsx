"use client";
// Level-complete card: stars, result, goal and XP, in the calm Mushaf style.
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { Icon } from "@/components/Icons";

const COLORS = ["#B8902F", "#B4442F", "#2E7D57", "#2F6690", "#5D6660", "#ff8a3d"];
export default function Celebration({ stars, title, rows, onRetry, nextHref, children }: {
  stars: number; title?: string; rows: { label: string; value: string }[]; onRetry: () => void; nextHref?: string; children?: React.ReactNode;
}) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const head = title ?? (stars === 3 ? (ar ? "ممتاز! ما شاء الله" : "Amazing! Ma sha Allah") : stars === 2 ? (ar ? "رائع، أحسنت!" : "Great job!") : (ar ? "بداية جيدة!" : "Good start!"));
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#1F2A24]/40 p-4">
      <div className="sheet pop relative w-full max-w-md p-6 text-center">
        <div className="mt-3 flex justify-center gap-2">
          {[1, 2, 3].map((i) => (
            <span key={i} className="pop" style={{ animationDelay: `${0.25 + i * 0.18}s` }}>
              <Icon name="star" className={`${i === 2 ? "h-20 w-20 -mt-3" : "h-14 w-14"} ${i <= stars ? "text-[#B8902F]" : "text-[#E1D9C6]"}`} />
            </span>
          ))}
        </div>
        <h2 className="mt-2 text-3xl font-semibold">{head}</h2>
        <div className="mt-4 grid gap-2">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between rounded-2xl bg-[#F3EEE2] px-4 py-2.5 font-medium">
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
