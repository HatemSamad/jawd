"use client";
import Link from "next/link";
import { LEVELS, UNITS } from "@/data/lessons";
import { useLang } from "@/lib/i18n";
import { useProgress } from "@/lib/progress";

export default function Home() {
  const { t, lang } = useLang();
  const p = useProgress();
  const nextUp = LEVELS.find((l) => !p.stars[l.id])?.id;
  return (
    <div className="pt-8">
      <section className="mb-10 text-center">
        <h1 className="quran text-6xl text-jade">جود</h1>
        <p className="mt-2 text-xl font-semibold">{t("tagline")}</p>
        <p className="mt-2 text-muted">{t("heroSub")}</p>
      </section>
      {UNITS.map((u, ui) => {
        const lv = LEVELS.filter((l) => l.unit === u.id);
        return (
          <section key={u.id} className="mb-10">
            <div className="card mb-6 flex items-center gap-4 p-4" style={{ background: ui === 4 ? "var(--color-gold-soft)" : undefined }}>
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-jade font-bold text-white">{ui + 1}</div>
              <div>
                <h2 className="text-lg font-bold">{u.title[lang]}</h2>
                <p className="text-sm text-muted">{u.desc[lang]}</p>
              </div>
            </div>
            <ol className="flex flex-col items-center gap-5">
              {lv.map((l, i) => {
                const s = p.stars[l.id] ?? 0;
                const offset = [0, 60, 90, 60, 0, -60, -90, -60][(i + ui * 2) % 8];
                return (
                  <li key={l.id} style={{ transform: `translateX(${lang === "ar" ? -offset : offset}px)` }} className="flex flex-col items-center">
                    <Link href={`/${l.kind}/${l.id}`} aria-label={l.title[lang]}
                      className={`group relative grid ${l.id === nextUp ? "h-24 w-24 ring-4 ring-gold/50" : "h-20 w-20"} place-items-center rounded-full text-3xl font-bold shadow-[0_6px_0] transition hover:-translate-y-0.5 ${s ? "bg-jade text-white shadow-[color-mix(in_srgb,var(--color-jade)_60%,black)]" : "bg-card text-jade shadow-line border-2 border-line"}`}>
                      <span className="quran leading-none">{l.icon}</span>
                      {l.id === nextUp && <span className="bob absolute -top-9 left-1/2 whitespace-nowrap rounded-xl border-2 border-jade bg-card px-3 py-1 text-xs font-bold text-jade">{t("start")}</span>}
                      <span className="absolute -bottom-2 rounded-full bg-card px-2 text-[10px] font-semibold text-muted border border-line">{l.kind === "mirror" ? "📷 " + t("camera") : "🎙 " + t("mic")}</span>
                    </Link>
                    <span className="mt-3 text-sm font-semibold">{l.title[lang]}</span>
                    <span className="text-gold" aria-label={`${s} stars`}>{"★".repeat(s)}<span className="text-line">{"★".repeat(3 - s)}</span></span>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <p className="mt-6 text-center text-xs text-muted">{t("privacy")} {t("teacher")}</p>
    </div>
  );
}
