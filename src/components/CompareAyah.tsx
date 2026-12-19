"use client";
// Side-by-side replay: the learner's own recitation of an ayah vs Sheikh Mishary Alafasy, with words lighting up
// as each plays and "rhythm bars" showing how long each word was held.
import { useEffect, useRef, useState } from "react";
import ALAFASY from "@/data/alafasy-fatiha.json";
import type { Word } from "@/data/fatiha";
import { useLang } from "@/lib/i18n";
import { Icon } from "@/components/Icons";

export type UserTake = { url: string; start: number; end: number; times: number[] };

export default function CompareAyah({ a, words, user }: { a: number; words: Word[]; user: UserTake | null }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const q = (ALAFASY as { url: string; segs: number[][] }[])[a];
  const [who, setWho] = useState<"you" | "qari" | null>(null);
  const [idx, setIdx] = useState(-1);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);

  const qDur = q.segs.map(([s, e]) => (e - s) / 1000);
  const qTotal = (q.segs[q.segs.length - 1][1] - q.segs[0][0]) / 1000;
  const uTimes = user ? words.map((_, i) => user.times[i] ?? user.start + ((user.end - user.start) * i) / words.length) : [];
  const uDur = user ? uTimes.map((t, i) => Math.max(0.15, (i + 1 < uTimes.length ? uTimes[i + 1] : user.end) - t)) : [];
  const uTotal = user ? user.end - user.start : 0;
  const scale = Math.max(qTotal, uTotal, 0.1);

  function stop() { audio.current?.pause(); audio.current = null; setWho(null); setIdx(-1); }
  function play(kind: "you" | "qari", then?: () => void) {
    stop();
    const el = new Audio(kind === "qari" ? q.url : user!.url);
    audio.current = el; setWho(kind);
    const end = () => { if (audio.current === el) { stop(); then?.(); } };
    el.ontimeupdate = () => {
      const t = el.currentTime;
      if (kind === "qari") setIdx(q.segs.findIndex(([s, e]) => t * 1000 >= s && t * 1000 < e));
      else { if (t >= user!.end) { el.pause(); end(); return; } let k = -1; uTimes.forEach((x, i) => { if (t >= x) k = i; }); setIdx(k); }
    };
    el.onended = end;
    if (kind === "you") el.currentTime = Math.max(0, user!.start);
    el.play().catch(stop);
  }

  const Row = ({ kind, durs, total, label }: { kind: "you" | "qari"; durs: number[]; total: number; label: string }) => (
    <div className="flex items-center gap-3">
      <button onClick={() => (who === kind ? stop() : play(kind))} disabled={kind === "you" && !user} aria-label={`Play ${label}`}
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${kind === "qari" ? "bg-sun text-night shadow-[0_4px_0_#c98a00]" : "bg-pink text-white shadow-[0_4px_0_#b81d66]"} disabled:opacity-40`}>
        {who === kind ? <span className="h-4 w-4 rounded bg-current" /> : <Icon name="play" className="h-5 w-5" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between text-xs font-bold text-lilac"><span>{label}</span><span>{total.toFixed(1)}s</span></div>
        <div className="mt-1 flex h-11 gap-1" dir="rtl" style={{ width: `${(total / scale) * 100}%` }}>
          {words.map((w, i) => (
            <span key={w.key} style={{ flexGrow: durs[i] || 0.2 }}
              className={`quran grid min-w-0 place-items-center overflow-hidden rounded-lg text-base leading-none transition ${who === kind && idx === i ? (kind === "qari" ? "scale-105 bg-sun text-night" : "scale-105 bg-pink text-white") : "bg-white/12 text-white/90"}`}>{w.plain}</span>
          ))}
        </div>
      </div>
    </div>
  );

  const ratio = user ? uTotal / qTotal : 1;
  return (
    <div className="mt-3 rounded-2xl bg-black/20 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-extrabold">{ar ? "قارن مع الشيخ مشاري العفاسي" : "Compare with Sheikh Mishary Alafasy"}</span>
        {user && <button onClick={() => play("you", () => play("qari"))} className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold hover:bg-white/25">{ar ? "▶ أنت ثم العفاسي" : "▶ You, then Alafasy"}</button>}
      </div>
      <div className="grid gap-2">
        <Row kind="you" durs={uDur} total={uTotal} label={ar ? "أنت" : "You"} />
        <Row kind="qari" durs={qDur} total={qTotal} label={ar ? "مشاري العفاسي" : "Mishary Alafasy"} />
      </div>
      {user && (
        <p className="mt-2 text-xs font-bold text-lilac">
          {ratio < 0.7 ? (ar ? "أنت أسرع بكثير من الشيخ. تمهّل وأطِل المدود." : "You're much faster than the Sheikh. Slow down and give the madds their length.")
            : ratio > 1.5 ? (ar ? "أنت أبطأ بكثير. حاول أن تتصل التلاوة بسلاسة." : "You're much slower. Try to flow more smoothly.")
            : (ar ? "إيقاعك قريب من الشيخ. ما شاء الله!" : "Your rhythm is close to the Sheikh's. Ma sha Allah!")}
        </p>
      )}
    </div>
  );
}
