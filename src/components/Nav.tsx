"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/lib/i18n";
import { useProgress } from "@/lib/progress";
import { Icon } from "@/components/Icons";

export default function Nav() {
  const { t, toggle, lang } = useLang();
  const p = useProgress();
  const path = usePathname();
  const links = [
    { href: "/", label: t("path"), icon: "home" as const },
    { href: "/fatiha", label: lang === "ar" ? "الفاتحة" : "Al-Fatiha", icon: "book" as const },
    { href: "/makharij", label: t("makharij"), icon: "map" as const },
  ];
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#E7E0CF] bg-[#FBF8F1]/95">
        <nav className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2">
                        <span className="quran text-3xl leading-none text-[#1E4636]">جود</span><span className="font-semibold">Jawd</span>
          </Link>
          <div className="ms-4 hidden gap-1 md:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={`flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold ${path === l.href ? "bg-[#EFE9DB] text-[#1E4636]" : "text-lilac hover:bg-[#F3EEE2]"}`}>
                <Icon name={l.icon} className="h-5 w-5" />{l.label}
              </Link>
            ))}
          </div>
          <div className="ms-auto flex items-center gap-1.5">
            <span className="flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium text-lilac" title={t("streak")}><Icon name="fire" className="h-5 w-5" />{p.streak}</span>
            <span className="flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium text-lilac"><Icon name="gem" className="h-5 w-5" />{p.xp}</span>
            <button onClick={toggle} className="rounded-full border border-[#E1D9C6] px-3 py-1 text-sm font-medium hover:bg-[#F3EEE2]" aria-label="Switch language">{lang === "en" ? "عربي" : "EN"}</button>
          </div>
        </nav>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-white/10 bg-[#FBF8F1] pb-[max(env(safe-area-inset-bottom),8px)] pt-2  md:hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={`grid justify-items-center text-xs font-bold ${path === l.href ? "text-sun" : "text-lilac"}`}>
            <Icon name={l.icon} className="h-6 w-6" />{l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
