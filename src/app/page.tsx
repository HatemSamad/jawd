"use client";
import Link from "next/link";
import { useState } from "react";
import { ayah, LEVELS, UNITS, type Level } from "@/data/lessons";
import { useLang } from "@/lib/i18n";
import { useProgress } from "@/lib/progress";
import { Icon } from "@/components/Icons";
import Mouth from "@/components/Mouth";

// Home, "Mushaf" direction: ivory paper, one green call to action, and a plain numbered path
// (Mobbin references: Ahead's numbered journey, Insight Timer's quiet home, Headspace's single "Begin").
export default function Home() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const p = useProgress();
  const [open, setOpen] = useState<Level | null>(null);
  const nextUp = LEVELS.find((l) => !p.stars[l.id]) ?? LEVELS[0];
  const [unit, setUnit] = useState<string>(nextUp.unit);

  return (
    <div className="mx-auto max-w-xl pt-8">
      <h1 className="text-3xl font-semibold">{ar ? "السلام عليكم" : "Assalamu alaikum"}</h1>
      <p className="mt-1 text-lilac">{ar ? "دقائق هادئة مع القرآن اليوم؟" : "A few quiet minutes with the Qur'an today?"}</p>

      <Link href="/fatiha" className="mt-6 block rounded-3xl bg-[#1E4636] p-5 text-[#FBF8F1] transition hover:bg-[#1A3D2F] sm:p-6">
        <p className="quran text-end text-2xl leading-loose text-[#F3EBD7] sm:text-3xl">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>
        <div className="mt-2 flex items-center justify-between gap-4">
          <div>
            <div className="text-lg font-semibold">{ar ? "اقرأ الفاتحة" : "Recite Al-Fatiha"}</div>
            <div className="text-sm text-[#CFDAD2]">{ar ? "معلّمك يستمع إليك كلمة كلمة" : "Your teacher listens, word by word"}</div>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FBF8F1] text-[#1E4636]"><Icon name="arrow" className="h-5 w-5 rtl:rotate-180" /></span>
        </div>
      </Link>

      <h2 className="mt-9 mb-3 text-sm font-semibold text-lilac">{ar ? "طريقك" : "Your path"}</h2>
      <ol className="relative">
        <span className="absolute start-[21px] top-6 bottom-6 w-0.5 bg-[#E1D9C6]" aria-hidden />
        {UNITS.map((u, ui) => {
          const lv = LEVELS.filter((l) => l.unit === u.id);
          const doneN = lv.filter((l) => p.stars[l.id]).length;
          const done = doneN === lv.length;
          const cur = u.id === nextUp.unit;
          const isOpen = unit === u.id;
          return (
            <li key={u.id} className="relative">
              <button onClick={() => setUnit(isOpen ? "" : u.id)} aria-expanded={isOpen} className="flex min-h-[68px] w-full items-center gap-4 py-2 text-start">
                <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full font-semibold ${done ? "border border-[#C4D3C8] bg-[#E7EDE8] text-[#1E4636]" : cur ? "bg-[#1E4636] text-[#FBF8F1]" : "border border-[#D6CDB8] bg-[#FBF8F1] text-lilac"}`}>
                  {done ? <Icon name="check" className="h-5 w-5" /> : ui + 1}
                </span>
                <span className="flex-1">
                  <span className={`block ${cur ? "font-semibold" : "font-medium"}`}>{u.title[lang]}</span>
                  <span className="block text-sm text-lilac">{done ? (ar ? "مكتمل" : "Done") : ar ? `${doneN} من ${lv.length} مستويات` : `${doneN} of ${lv.length} levels`}</span>
                </span>
                {cur && !isOpen && <span className="btn btn-sun min-h-[44px] px-5 py-2 text-sm">{ar ? "تابع" : "Continue"}</span>}
              </button>
              {isOpen && (
                <div className="ms-[60px] mb-3 overflow-hidden rounded-2xl border border-[#E4DDCB] bg-[#FFFFFF]">
                  {lv.map((l, i) => {
                    const s = p.stars[l.id] ?? 0, next = l.id === nextUp.id;
                    return (
                      <button key={l.id} onClick={() => setOpen(l)} className={`flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-[#F7F3EA] ${i ? "border-t border-[#EFE9DB]" : ""}`}>
                        <span className="quran grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F3EEE2] text-xl leading-none text-[#1E4636]">{l.icon}</span>
                        <span className="flex-1">
                          <span className={`block text-[15px] ${next ? "font-semibold" : "font-medium"}`}>{l.title[lang]}</span>
                          <span className="flex items-center gap-1 text-xs text-lilac"><Icon name={l.kind === "mirror" ? "camera" : "mic"} className="h-3.5 w-3.5" />{l.kind === "mirror" ? (ar ? "كاميرا" : "Camera") : (ar ? "مايك" : "Microphone")}</span>
                        </span>
                        {next ? <span className="rounded-full bg-[#1E4636] px-3 py-1 text-xs font-semibold text-[#FBF8F1]">{ar ? "التالي" : "Next"}</span>
                          : <span className="flex" aria-label={`${s} of 3 stars`}>{[1, 2, 3].map((k) => <Icon key={k} name="star" className={`h-4 w-4 ${k <= s ? "text-[#B8902F]" : "text-[#E1D9C6]"}`} />)}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-8 text-center text-sm text-lilac">{ar ? "يُحلَّل الفيديو والصوت على جهازك. جود للتدرّب، وتأكّد دائمًا مع معلّم مُجاز." : "Video and audio are analysed on your device. Jawd is for practice; always confirm with a qualified teacher."}</p>

      {open && <LevelSheet l={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function LevelSheet({ l, onClose }: { l: Level; onClose: () => void }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const u = UNITS.find((x) => x.id === l.unit)!;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#1F2A24]/40 sm:items-center" onClick={onClose}>
      <div className="sheet pop relative w-full max-w-md rounded-b-none p-6 sm:rounded-b-[1.6rem]" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={l.title[lang]}>
        <button onClick={onClose} className="absolute end-4 top-4 grid h-11 w-11 place-items-center rounded-full border border-[#E1D9C6] bg-[#FFFFFF]" aria-label="Close"><Icon name="x" className="h-4 w-4" /></button>
        <span className="text-xs font-semibold tracking-wider text-lilac uppercase">{u.title[lang]}</span>
        <h3 className="mt-1 pe-12 text-2xl font-semibold">{l.title[lang]}</h3>
        <div className="frame my-4"><div className="grid place-items-center p-4">
          {l.kind === "mirror" ? <Mouth shape={l.shape} className="w-52" /> : <p className="quran text-center text-3xl">{l.ayat.map(ayah).join(" ۝ ")}</p>}
        </div></div>
        <p className="text-[#1F2A24]">{l.how[lang]}</p>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-lilac"><Icon name={l.kind === "mirror" ? "camera" : "mic"} className="h-4 w-4" />{l.kind === "mirror" ? (ar ? "كاميرا" : "Camera") : (ar ? "مايك" : "Microphone")}{l.kind === "mirror" && (l.silent || l.hiss) ? (ar ? " + مايك" : " + mic") : ""}</p>
        <Link href={`/${l.kind}/${l.id}`} className="btn btn-sun mt-5 w-full text-lg"><Icon name="play" className="h-5 w-5" />{ar ? "ابدأ المستوى" : "Start level"}</Link>
      </div>
    </div>
  );
}
