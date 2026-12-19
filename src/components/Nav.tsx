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
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#14053f]/70 backdrop-blur-md">
        <nav className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2">
            <img src="/logo.png" alt="" className="h-10 w-10 rounded-xl shadow-[0_4px_0_#2a0b78]" />
            <span className="quran text-3xl leading-none text-white">جود</span>
          </Link>
          <div className="ms-4 hidden gap-1 md:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={`flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold ${path === l.href ? "bg-white/15 text-sun" : "text-lilac hover:bg-white/10"}`}>
                <Icon name={l.icon} className="h-5 w-5" />{l.label}
              </Link>
            ))}
          </div>
          <div className="ms-auto flex items-center gap-1.5">
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-extrabold" title={t("streak")}><Icon name="fire" className="h-5 w-5" />{p.streak}</span>
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-extrabold"><Icon name="gem" className="h-5 w-5" />{p.xp}</span>
            <button onClick={toggle} className="rounded-full bg-white/10 px-3 py-1 font-extrabold hover:bg-white/20" aria-label="Switch language">{lang === "en" ? "عربي" : "EN"}</button>
          </div>
        </nav>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-white/10 bg-[#14053f]/90 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur-md md:hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={`grid justify-items-center text-xs font-bold ${path === l.href ? "text-sun" : "text-lilac"}`}>
            <Icon name={l.icon} className="h-6 w-6" />{l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
