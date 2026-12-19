"use client";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { useProgress } from "@/lib/progress";

export default function Nav() {
  const { t, toggle, lang } = useLang();
  const p = useProgress();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-sand/90 backdrop-blur">
      <nav className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-baseline gap-2 font-bold text-jade">
          <span className="quran text-3xl leading-none">جود</span><span className="text-lg">Jawd</span>
        </Link>
        <div className="ms-auto flex items-center gap-2 text-sm">
          <Link href="/" className="hidden rounded-full px-3 py-2 hover:bg-jade-soft sm:block">{t("path")}</Link>
          <Link href="/makharij" className="rounded-full px-3 py-2 hover:bg-jade-soft">{t("makharij")}</Link>
          <span className="rounded-full bg-gold-soft px-3 py-1.5 font-semibold" title={t("streak")}>🔥 {p.streak}</span>
          <span className="rounded-full bg-jade-soft px-3 py-1.5 font-semibold text-jade">{p.xp} {t("xp")}</span>
          <button onClick={toggle} className="btn-ghost rounded-full px-3 py-1.5 font-semibold" aria-label="Switch language">
            {lang === "en" ? "عربي" : "EN"}
          </button>
        </div>
      </nav>
    </header>
  );
}
