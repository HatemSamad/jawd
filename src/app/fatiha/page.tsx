"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { AYAT, LEGEND, SPECIAL } from "@/data/fatiha";
import { audioUrl } from "@/data/lessons";
import { analyse, recordUtterance, speech, type Metrics } from "@/lib/audio";
import { useLang } from "@/lib/i18n";
import { award } from "@/lib/progress";
import PermissionGate, { type PermState } from "@/components/PermissionGate";
import Celebration from "@/components/Celebration";
import { Icon } from "@/components/Icons";

const TEMPO = { slow: 0.6, medium: 0.45, fast: 0.33 } as const;
type Tempo = keyof typeof TEMPO;
type Check = { ok: boolean; warn?: boolean; label: string; detail: string };
type Result = { a: number; missed: Set<number>; heard: boolean; checks: Check[]; score: number; arid: number; m: Metrics };

const norm = (s: string) => s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, "").replace(/[ٱأإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, "").trim();
function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const similar = (x: string, y: string) => x === y || (x.length > 2 && y.length > 2 && (y.includes(x) || x.includes(y))) || 1 - lev(x, y) / Math.max(x.length, y.length) >= 0.7;
const syllables = (s: string) => (s.match(/[\u064B-\u0650\u0652\u06E1]/g) ?? []).length;

export default function Fatiha() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const [perm, setPerm] = useState<PermState>("ask");
  const [ready, setReady] = useState(false);
  const [tempo, setTempo] = useState<Tempo>("medium");
  const [active, setActive] = useState<number | null>(null);
  const [phase, setPhase] = useState<"idle" | "listen" | "busy">("idle");
  const [level, setLevel] = useState<number[]>([]);
  const [results, setResults] = useState<Record<number, Result>>({});
  const [coach, setCoach] = useState<{ text: string; ai: boolean } | null>(null);
  const [celebrate, setCelebrate] = useState<{ stars: number; score: number } | null>(null);
  const stopFlag = useRef({ stop: false });
  const unit = TEMPO[tempo];

  async function allow() {
    setPerm("waiting");
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); setReady(true); }
    catch { setPerm("denied"); }
  }

  function evaluate(a: number, m: Metrics, heardText: string, srOk: boolean): Result {
    const words = AYAT[a].filter((w) => !w.end);
    const heard = heardText.split(/\s+/).map(norm).filter(Boolean);
    const missed = new Set<number>();
    if (srOk && heard.length) words.forEach((w, i) => { if (!heard.some((h) => similar(norm(w.plain), h))) missed.add(i); });
    const checks: Check[] = [];
    if (srOk) checks.push({ ok: missed.size === 0, label: ar ? "الكلمات" : "Words", detail: missed.size === 0 ? (ar ? "سُمعت كل الكلمات" : "Every word heard clearly") : (ar ? `${missed.size} كلمة فائتة أو غير واضحة` : `${missed.size} word${missed.size > 1 ? "s" : ""} missed or unclear (in red)`) });
    const c = m.endCounts, near = [2, 4, 6].reduce((x, y) => (Math.abs(y - c) < Math.abs(x - c) ? y : x));
    const endOk = c >= 1.4 && Math.abs(c - near) <= 0.8;
    checks.push({ ok: endOk, label: ar ? "المدّ العارض عند الوقف" : "Madd at the stop", detail: c < 1.4 ? (ar ? `قطعت المد (${c.toFixed(1)}). امدد حرف المد قبل الوقف ٢ أو ٤ أو ٦ حركات.` : `Cut short (${c.toFixed(1)} counts). Hold the madd before the stop for 2, 4 or 6.`) : endOk ? (ar ? `${c.toFixed(1)} حركات ≈ ${near} ✓` : `${c.toFixed(1)} counts ≈ ${near} ✓`) : (ar ? `${c.toFixed(1)} حركات، بين الأطوال. اختر ٢ أو ٤ أو ٦.` : `${c.toFixed(1)} counts, in between. Pick 2, 4 or 6 and keep it.`) });
    const sp = SPECIAL[a];
    if (sp?.kind === "lazim") { const v = m.innerCounts; checks.push({ ok: v >= 5, label: ar ? "المدّ اللازم في ٱلضَّآلِّينَ" : "Necessary madd in ٱلضَّآلِّينَ", detail: v >= 5 ? (ar ? `${v.toFixed(1)} حركات ✓ (المطلوب ٦)` : `${v.toFixed(1)} counts ✓ (needs 6)`) : (ar ? `${v.toFixed(1)} حركات فقط. يجب مدّها ست حركات كاملة.` : `Only ${v.toFixed(1)} counts. It must be held a full 6.`) }); }
    if (sp?.kind === "tabii") { const v = m.firstCounts; const ok = v >= 1.3 && v <= 3.2; checks.push({ ok, warn: !ok, label: ar ? "المدّ الطبيعي في مَٰلِكِ" : "Natural madd in مَٰلِكِ", detail: ok ? (ar ? `≈ ${v.toFixed(1)} حركات ✓` : `≈ ${v.toFixed(1)} counts ✓`) : v > 3.2 ? (ar ? `≈ ${v.toFixed(1)}، أطول من اللازم. المد الطبيعي حركتان.` : `≈ ${v.toFixed(1)}, too long. Natural madd is 2 counts.`) : (ar ? "قصير جدًا. امدد الألف حركتين." : "Too short. Stretch the alif for 2 counts.") }); }
    const minDur = syllables(words.map((w) => w.plain).join(" ")) * 0.17 * (unit / 0.45);
    const paceOk = m.durSec >= minDur;
    checks.push({ ok: paceOk, warn: !paceOk, label: ar ? "سرعة التلاوة" : "Pace", detail: paceOk ? (ar ? "سرعة مناسبة للترتيل" : "Good, calm tartil pace") : (ar ? "سريع جدًا. تمهّل وأعطِ كل حرف حقه." : "Too fast. Slow down and give every letter its right.") });
    if (m.longestPauseMs > 700 && a !== 6) checks.push({ ok: false, warn: true, label: ar ? "وقفة في وسط الآية" : "Pause mid-ayah", detail: ar ? "توقفت في وسط الآية. حاول قراءتها بنفس واحد." : "You stopped in the middle. Try the ayah in one breath." });
    const wordScore = srOk && words.length ? 1 - missed.size / words.length : 0.8;
    const other = checks.filter((x) => x.label !== (ar ? "الكلمات" : "Words"));
    const score = Math.round(100 * (0.5 * wordScore + 0.5 * (other.filter((x) => x.ok).length / Math.max(other.length, 1))));
    return { a, missed, heard: heard.length > 0, checks, score, arid: endOk ? near : 0, m };
  }

  async function start(from = 0) {
    stopFlag.current = { stop: false };
    setCoach(null); setCelebrate(null);
    const all: Record<number, Result> = from === 0 ? {} : { ...results };
    if (from === 0) setResults({});
    for (let a = from; a < 7 && !stopFlag.current.stop; a++) {
      setActive(a); setPhase("listen"); setLevel([]);
      const sr = speech(); sr?.start();
      const { frames, noise } = await recordUtterance({ silenceMs: 1200, signal: stopFlag.current, onLevel: (r) => setLevel((p) => [...p.slice(-47), r]) });
      setPhase("busy");
      const text = sr ? await sr.stop() : "";
      if (frames.length < 15) { if (stopFlag.current.stop) break; a--; continue; }
      const r = evaluate(a, analyse(frames, noise, unit), text, !!sr);
      all[a] = r; setResults({ ...all });
    }
    setPhase("idle"); setActive(null);
    const done = Object.values(all);
    if (done.length === 7) finish(done);
  }

  async function finish(done: Result[]) {
    const score = Math.round(done.reduce((s, r) => s + r.score, 0) / 7);
    const stars = score >= 85 ? 3 : score >= 65 ? 2 : 1;
    award("fatiha", stars);
    setCelebrate({ stars, score });
    const arids = done.map((r) => r.arid).filter(Boolean);
    const consistent = new Set(arids).size <= 1;
    const report = done.map((r) => ({ ayah: r.a + 1, missedWords: [...r.missed].map((i) => AYAT[r.a].filter((w) => !w.end)[i].plain), issues: r.checks.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail}`) }));
    const fallback = ar ? `نتيجتك ${score}٪. ${consistent ? "مدودك العارضة متسقة، أحسنت." : "اجعل طول المد العارض واحدًا في كل الآيات."} ركّز على الآيات ذات العلامات الحمراء.` : `You scored ${score}%. ${consistent ? "Your stopping madds were consistent, well done." : "Keep the madd at each stop the same length in every ayah (all 2, all 4 or all 6)."} Focus on the ayat marked in red.`;
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, rule: "full recitation of Surah Al-Fatiha", title: "Al-Fatiha tajweed check", ayah: "Al-Fatiha 1:1-7", target: "madd ʿāriḍ 2/4/6 consistent at every stop, madd lāzim 6 in ٱلضَّآلِّينَ, natural madd 2", measured: { overallScore: score, stopMaddConsistent: consistent, stopMaddLengths: done.map((r) => +r.m.endCounts.toFixed(1)), perAyah: report }, missed: report.flatMap((r) => r.missedWords), stars }) });
      const j = await res.json();
      setCoach(res.ok && j.feedback ? { text: j.feedback, ai: true } : { text: fallback, ai: false });
    } catch { setCoach({ text: fallback, ai: false }); }
  }

  const listening = phase !== "idle";
  const overall = Object.values(results);

  return (
    <div className="pt-5">
      <Link href="/" className="text-sm font-bold text-lilac hover:text-sun">← {ar ? "العودة" : "Back"}</Link>
      <section className="hero mt-3 p-6" style={{ ["--h" as string]: "#f5a524", ["--lip" as string]: "#9a5a00" }}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-3xl bg-white/20"><Icon name="sparkle" className="h-9 w-9" /></div>
          <div className="flex-1">
            <h1 className="text-3xl font-extrabold">{ar ? "معلّم الفاتحة الذكي" : "Al-Fatiha AI teacher"}</h1>
            <p className="text-white/90">{ar ? "اقرأ آية آية وقف بعد كل آية. يستمع جود ويصحّح: الكلمات، المد عند الوقف واتساقه، المد اللازم، المد الطبيعي، السرعة والوقفات." : "Recite ayah by ayah, pausing after each. Jawd listens and corrects: words, the madd at each stop and its consistency, the 6-count madd, natural madd, pace and pauses."}</p>
          </div>
        </div>
      </section>

      {!ready ? (
        <div className="glass mt-5"><PermissionGate kind="mic" state={perm} onAllow={allow} /></div>
      ) : (
        <>
          <div className="glass mt-5 flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <span className="text-lilac">{ar ? "طول الحركة:" : "Count speed:"}</span>
              {(Object.keys(TEMPO) as Tempo[]).map((k) => (
                <button key={k} disabled={listening} onClick={() => setTempo(k)} className={`rounded-full px-3 py-1.5 ${tempo === k ? "bg-sun text-night" : "bg-white/10"}`}>{ar ? { slow: "بطيء", medium: "متوسط", fast: "سريع" }[k] : k[0].toUpperCase() + k.slice(1)}</button>
              ))}
            </div>
            {listening ? (
              <button onClick={() => (stopFlag.current.stop = true)} className="btn btn-pink"><span className="h-4 w-4 rounded bg-white" />{ar ? "إيقاف" : "Stop"}</button>
            ) : (
              <button onClick={() => start(0)} className="btn btn-sun text-lg"><Icon name="mic" className="h-6 w-6" />{overall.length ? (ar ? "ابدأ من جديد" : "Start again") : (ar ? "ابدأ التلاوة" : "Start reciting")}</button>
            )}
          </div>
          {listening && (
            <div className="mt-3 flex items-center justify-center gap-3 font-bold">
              <span className="rounded-full bg-pink px-3 py-1 text-sm">● {phase === "busy" ? (ar ? "جارٍ التحليل…" : "Checking…") : (ar ? `الآية ${active! + 1}: أستمع…` : `Ayah ${active! + 1}: listening…`)}</span>
              <div className="flex h-10 items-center gap-[3px]" aria-hidden>
                {Array.from({ length: 48 }).map((_, i) => { const v = level[i - (48 - level.length)] ?? 0; return <span key={i} className="w-1 rounded-full bg-sun" style={{ height: `${Math.max(3, Math.min(40, v * 700))}px`, opacity: v ? 1 : 0.25 }} />; })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Mushaf */}
      <section className="relative mt-5 rounded-[2rem] border-[6px] border-double border-sun/70 bg-[#1b0a52]/90 p-5 shadow-[0_10px_0_#0b022a,inset_0_0_60px_#7c3aed40] sm:p-8">
        {["top-2 start-2", "top-2 end-2", "bottom-2 start-2", "bottom-2 end-2"].map((p) => <Icon key={p} name="sparkle" className={`absolute ${p} h-6 w-6 text-sun/80`} />)}
        <div className="mx-auto mb-5 max-w-sm rounded-full border-2 border-sun/60 bg-gradient-to-r from-sun/10 via-sun/25 to-sun/10 py-1 text-center">
          <span className="quran text-3xl text-sun">سُورَةُ ٱلْفَاتِحَةِ</span>
        </div>
        <div className="quran text-center text-[1.9rem] leading-[2.6] sm:text-[2.3rem]" dir="rtl">
          {AYAT.map((words, a) => {
            const r = results[a];
            let wi = -1;
            return (
              <span key={a} className={`rounded-2xl px-1 transition ${active === a ? "bg-sun/20 shadow-[0_0_0_2px_#ffc83d80]" : ""}`}>
                {words.map((w) => {
                  if (w.end) return (
                    <button key={w.key} onClick={() => new Audio(audioUrl(`1:${a + 1}`)).play().catch(() => {})} title={ar ? "استمع للحصري" : "Listen (Al-Husary)"}
                      className={`mx-1 inline-grid h-11 w-11 place-items-center rounded-full border-2 align-middle text-xl ${r ? (r.score >= 80 ? "border-mint bg-mint/20 text-mint" : r.score >= 55 ? "border-sun bg-sun/20 text-sun" : "border-pink bg-pink/20 text-pink") : "border-sun/60 text-sun"}`}>{w.plain}</button>
                  );
                  wi++;
                  const miss = r?.missed.has(wi);
                  return (
                    <span key={w.key} className={`rounded-lg ${miss ? "bg-pink/25 underline decoration-pink decoration-wavy decoration-2 underline-offset-[14px]" : r ? "underline decoration-mint/50 decoration-2 underline-offset-[14px]" : ""}`}>
                      {w.segs.map((s, i) => <span key={i} className={s.c}>{s.t}</span>)}{" "}
                    </span>
                  );
                })}
              </span>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm font-bold">
          {LEGEND.map((x) => <span key={x.c} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1"><span className={`${x.c} text-lg`}>●</span>{ar ? x.ar : x.en}</span>)}
        </div>
      </section>

      {/* Per-ayah report */}
      {overall.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {overall.sort((x, y) => x.a - y.a).map((r) => (
            <div key={r.a} className="glass p-4">
              <div className="flex items-center justify-between">
                <span className="font-extrabold">{ar ? `الآية ${r.a + 1}` : `Ayah ${r.a + 1}`}</span>
                <span className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${r.score >= 80 ? "bg-mint text-night" : r.score >= 55 ? "bg-sun text-night" : "bg-pink text-white"}`}>{r.score}%</span>
              </div>
              <ul className="mt-2 grid gap-1.5">
                {r.checks.map((c) => (
                  <li key={c.label} className="flex gap-2 text-sm">
                    <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md ${c.ok ? "bg-mint text-night" : c.warn ? "bg-sun text-night" : "bg-pink text-white"}`}><Icon name={c.ok ? "check" : "x"} className="h-3.5 w-3.5" /></span>
                    <span><b>{c.label}:</b> {c.detail}</span>
                  </li>
                ))}
              </ul>
              {!listening && r.score < 80 && <button onClick={() => start(r.a)} className="mt-3 text-sm font-bold text-sun hover:underline">↻ {ar ? "أعد من هذه الآية" : "Redo from this ayah"}</button>}
            </div>
          ))}
        </div>
      )}
      {coach && (
        <div className="hero mt-6 p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" />{ar ? "تقرير المعلّم" : "Teacher's report"}{coach.ai && <span className="rounded-full bg-white/20 px-2 text-xs">AI · Nebius</span>}</h2>
          <p className="mt-2">{coach.text}</p>
        </div>
      )}
      <p className="mt-6 text-center text-sm text-lilac">{ar ? "فحص الكلمات يعمل في متصفح كروم. جود للتدرّب، وتأكّد دائمًا مع معلّم مُجاز." : "Word checking works in Chrome. Jawd is for practice; always confirm with a qualified teacher."}</p>
      {celebrate && (
        <Celebration stars={celebrate.stars} onRetry={() => { setCelebrate(null); start(0); }}
          rows={[{ label: ar ? "النتيجة" : "Score", value: `${celebrate.score}%` }, { label: "XP", value: `+${celebrate.stars * 10 + 5}` }, { label: ar ? "الآيات" : "Ayat", value: "7/7" }]}>
          <button onClick={() => setCelebrate(null)} className="btn btn-glass mt-4 w-full">{ar ? "عرض التقرير المفصّل" : "See the detailed report"}</button>
        </Celebration>
      )}
    </div>
  );
}
