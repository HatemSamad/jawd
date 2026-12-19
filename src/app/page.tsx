"use client";
import Link from "next/link";
import { useState } from "react";
import { ayah, LEVELS, UNITS, type Level } from "@/data/lessons";
import { useLang } from "@/lib/i18n";
import { useProgress } from "@/lib/progress";
import { Icon } from "@/components/Icons";
import Mouth from "@/components/Mouth";

export default function Home() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const p = useProgress();
  const [open, setOpen] = useState<Level | null>(null);
  const nextUp = LEVELS.find((l) => !p.stars[l.id]) ?? LEVELS[0];
  const total = Object.values(p.stars).reduce((a, b) => a + b, 0);
  const done = LEVELS.filter((l) => p.stars[l.id]).length;
  const today = Math.min(3, done);

  return (
    <div className="pt-4 sm:pt-6">
      {/* Hero: compact row on phone (logo beside the greeting), full layout from sm up */}
      <section className="hero p-4 sm:p-8">
        <div className="flex items-center gap-4 sm:gap-6">
          <img src="/logo.png" alt="Jawd" className="float h-16 w-16 shrink-0 rounded-2xl shadow-[0_5px_0_#2a0b78] sm:h-36 sm:w-36 sm:rounded-[2rem] sm:shadow-[0_8px_0_#2a0b78]" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-lilac sm:text-base">{ar ? "السلام عليكم!" : "Assalamu alaikum!"}</p>
            <h1 className="text-2xl font-extrabold leading-tight sm:text-5xl">{ar ? "لنُجوِّد تلاوتك اليوم" : "Let's make your recitation shine"}</h1>
            <p className="mt-2 hidden text-lilac sm:block">{ar ? "جود يرى شفتيك ويسمع صوتك ويعطيك نصائح فورية." : "Jawd sees your lips, hears your voice and gives instant tips."}</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 sm:ms-[168px] sm:gap-3">
          <button onClick={() => setOpen(nextUp)} className="btn btn-sun shrink-0 px-5 text-base sm:text-lg"><Icon name="play" className="h-5 w-5" />{done ? (ar ? "تابع" : "Continue") : (ar ? "ابدأ" : "Start")}</button>
          <div className="min-w-0 flex-1 rounded-2xl bg-white/12 px-3 py-1.5 sm:max-w-[220px] sm:flex-none">
            <div className="flex items-center justify-between text-xs font-bold text-lilac"><span>{ar ? "هدف اليوم" : "Daily goal"}</span><span className="text-white">{today}/3</span></div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-mint transition-all duration-700" style={{ width: `${(today / 3) * 100}%` }} /></div>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-2xl bg-white/12 px-3 py-2 font-extrabold"><Icon name="star" className="h-5 w-5 text-sun" />{total}</div>
        </div>
      </section>

      {/* Featured: Al-Fatiha AI, a slim card on phone */}
      <Link href="/fatiha" className="hero group mt-4 block p-4 sm:mt-6 sm:p-6" style={{ ["--h" as string]: "#f5a524", ["--lip" as string]: "#9a5a00" }}>
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20 transition group-hover:rotate-6 sm:h-20 sm:w-20 sm:rounded-3xl"><Icon name="sparkle" className="h-7 w-7 sm:h-11 sm:w-11" /></div>
          <div className="min-w-0 flex-1">
            <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-extrabold">{ar ? "جديد · ذكاء اصطناعي" : "NEW · AI"}</span>
            <h2 className="mt-1 text-lg leading-snug font-extrabold sm:text-2xl">{ar ? "اقرأ الفاتحة، والذكاء الاصطناعي يصحّح لك" : "Recite Al-Fatiha, the AI corrects you"}</h2>
            <p className="hidden text-white/85 sm:block">{ar ? "آية بآية: الكلمات، المدود، اتساق المد العارض، والمد اللازم." : "Ayah by ayah: words, madd counts, consistent stops and the 6-count madd."}</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/25 text-xl font-extrabold sm:hidden" aria-hidden>{ar ? "←" : "→"}</span>
          <p className="quran hidden text-3xl text-white drop-shadow sm:block">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>
        </div>
      </Link>

      {/* Worlds */}
      <h2 className="mt-10 mb-4 text-2xl font-extrabold">{ar ? "العوالم" : "Worlds"}</h2>
      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6">
        {UNITS.map((u, ui) => {
          const lv = LEVELS.filter((l) => l.unit === u.id);
          const got = lv.reduce((a, l) => a + (p.stars[l.id] ?? 0), 0);
          return (
            <section key={u.id} className="hero p-4 sm:p-6" style={{ ["--h" as string]: u.color, ["--lip" as string]: u.lip, ["--x" as string]: ui % 2 ? "0%" : "100%" }}>
              <Planet glyph={u.glyph} side="end" />
              <div className="relative max-w-[70%]">
                <span className="rounded-full bg-white/25 px-3 py-0.5 text-xs font-extrabold">{ar ? `العالم ${ui + 1}` : `World ${ui + 1}`}{ui === 4 ? " 👑" : ""}</span>
                <h3 className="mt-1 text-xl font-extrabold sm:text-3xl">{u.title[lang]}</h3>
                <p className="text-sm text-white/85 sm:text-base">{u.desc[lang]}</p>
                <div className="mt-2 flex items-center gap-2 text-sm font-bold">
                  <div className="h-2.5 w-32 overflow-hidden rounded-full bg-black/20"><div className="h-full rounded-full bg-white" style={{ width: `${(got / (lv.length * 3)) * 100}%` }} /></div>
                  <Icon name="star" className="h-4 w-4 text-sun" />{got}/{lv.length * 3}
                </div>
              </div>
              <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {lv.map((l, i) => {
                  const s = p.stars[l.id] ?? 0, cur = l.id === nextUp.id;
                  return (
                    <button key={l.id} onClick={() => setOpen(l)} style={{ rotate: `${i % 2 ? 1.5 : -1.5}deg` }}
                      className={`tile relative rounded-3xl bg-white p-3 text-start text-night shadow-[0_6px_0_rgba(0,0,0,.25)] transition hover:-translate-y-1 hover:rotate-0 ${cur ? "glow" : ""}`}>
                      {cur && <span className="bob absolute -top-3 end-3 rounded-full bg-sun px-2.5 py-0.5 text-xs font-extrabold text-night shadow-[0_3px_0_#c98a00]">{ar ? "ابدأ" : "START"}</span>}
                      <div className="tile-glyph grid h-16 w-full place-items-center rounded-2xl text-4xl text-white" style={{ background: `linear-gradient(160deg, ${u.color}, ${u.lip})` }}>
                        <span className="quran leading-none">{l.icon}</span>
                      </div>
                      <div className="mt-2 text-sm font-extrabold leading-tight">{l.title[lang]}</div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="flex items-center gap-1 text-xs font-bold text-violet"><Icon name={l.kind === "mirror" ? "camera" : "mic"} className="h-4 w-4" />{l.kind === "mirror" ? (ar ? "كاميرا" : "Camera") : (ar ? "مايك" : "Mic")}</span>
                        <span className="flex">{[1, 2, 3].map((k) => <Icon key={k} name="star" className={`h-4 w-4 ${k <= s ? "text-sun" : "text-black/15"}`} />)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-8 text-center text-sm text-lilac">{ar ? "يُحلَّل الفيديو والصوت على جهازك. جود للتدرّب، وتأكّد دائمًا مع معلّم مُجاز." : "Video and audio are analysed on your device. Jawd is for practice; always confirm with a qualified teacher."}</p>

      {open && <LevelSheet l={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Planet({ glyph, side }: { glyph: string; side: "start" | "end" }) {
  return (
    <svg viewBox="0 0 200 200" className={`pointer-events-none absolute -top-6 ${side === "end" ? "-end-6" : "-start-6"} h-44 w-44 opacity-90 sm:h-52 sm:w-52`} aria-hidden>
      <circle cx="100" cy="100" r="58" fill="#ffffff2e" /><circle cx="100" cy="100" r="44" fill="#ffffff26" />
      <ellipse cx="100" cy="104" rx="90" ry="20" fill="none" stroke="#ffffff55" strokeWidth="6" transform="rotate(-18 100 100)" />
      <text x="100" y="118" textAnchor="middle" fontSize="56" fill="#fff" style={{ fontFamily: "var(--font-quran)" }}>{glyph}</text>
      <path d="M170 30l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#ffe08a" />
    </svg>
  );
}

function LevelSheet({ l, onClose }: { l: Level; onClose: () => void }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const u = UNITS.find((x) => x.id === l.unit)!;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#0b022a]/70 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="hero pop w-full max-w-md rounded-b-none p-6 sm:rounded-b-[1.8rem]" style={{ ["--h" as string]: u.color, ["--lip" as string]: u.lip }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={l.title[lang]}>
        <button onClick={onClose} className="absolute end-4 top-4 rounded-full bg-white/20 p-2" aria-label="Close"><Icon name="x" className="h-4 w-4" /></button>
        <span className="rounded-full bg-white/25 px-3 py-0.5 text-xs font-extrabold">{u.title[lang]}</span>
        <h3 className="mt-2 text-3xl font-extrabold">{l.title[lang]}</h3>
        <div className="my-4 grid place-items-center rounded-3xl bg-black/15 p-4">
          {l.kind === "mirror" ? <Mouth shape={l.shape} className="w-56" /> : <p className="quran text-center text-3xl text-white">{l.ayat.map(ayah).join(" ۝ ")}</p>}
        </div>
        <p className="text-white/90">{l.how[lang]}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
          <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><Icon name={l.kind === "mirror" ? "camera" : "mic"} className="h-4 w-4" />{l.kind === "mirror" ? (ar ? "كاميرا" : "Camera") : (ar ? "مايك" : "Microphone")}{l.kind === "mirror" && (l.silent || l.hiss) ? (ar ? " + مايك" : " + mic") : ""}</span>
          <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><Icon name="gem" className="h-4 w-4" />+35 XP</span>
        </div>
        <Link href={`/${l.kind}/${l.id}`} className="btn btn-sun mt-5 w-full text-lg"><Icon name="play" className="h-5 w-5" />{ar ? "ابدأ المستوى" : "Play level"}</Link>
      </div>
    </div>
  );
}
