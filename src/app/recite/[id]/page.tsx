"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { audioUrl, ayah, level, LEVELS, UNITS, type ReciteLevel } from "@/data/lessons";
import { analyse, recordUtterance, score, speech, wordDiff, type Metrics } from "@/lib/audio";
import { useLang } from "@/lib/i18n";
import { maddCounts, saveUnit, savedUnit } from "@/lib/madd";
import { alreadyGranted } from "@/lib/perm";
import { award } from "@/lib/progress";
import PermissionGate, { type PermState } from "@/components/PermissionGate";
import Celebration from "@/components/Celebration";
import { Icon } from "@/components/Icons";

const TEMPO = { slow: 0.6, medium: 0.45, fast: 0.33 } as const;
type Tempo = keyof typeof TEMPO;

export default function RecitePage() {
  const { id } = useParams<{ id: string }>();
  const l = level(id) as ReciteLevel | undefined;
  const { lang } = useLang();
  const ar = lang === "ar";
  const [perm, setPerm] = useState<PermState>("ask");
  const [ready, setReady] = useState(false);
  useEffect(() => { alreadyGranted(["microphone"]).then((g) => g && setReady(true)); }, []);
  const [tempo, setTempo] = useState<Tempo>("medium");
  const [phase, setPhase] = useState<"idle" | "rec" | "busy" | "done">("idle");
  const [lv, setLv] = useState<number[]>([]);
  const [beat, setBeat] = useState(0);
  const [m, setM] = useState<Metrics | null>(null);
  const [stars, setStars] = useState(0);
  const [missed, setMissed] = useState<string[] | null>(null);
  const [coach, setCoach] = useState<{ text: string; ai: boolean } | null>(null);
  const [showCele, setShowCele] = useState(false);
  const stopFlag = useRef({ stop: false });

  if (!l || l.kind !== "recite") return <p className="pt-10">Not found</p>;
  const u = UNITS.find((x) => x.id === l.unit)!;
  const next = LEVELS[LEVELS.findIndex((x) => x.id === l.id) + 1];
  const unit = TEMPO[tempo];
  const timed = l.rule === "madd" || l.rule === "ghunnah";

  async function allow() {
    setPerm("waiting");
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); setReady(true); }
    catch { setPerm("denied"); }
  }

  async function record() {
    setM(null); setCoach(null); setMissed(null); setLv([]); setPhase("rec");
    stopFlag.current = { stop: false };
    const sr = speech(); sr?.start();
    const t0 = performance.now();
    const { frames, noise } = await recordUtterance({ silenceMs: l!.rule === "waqf" ? 2200 : 1300, signal: stopFlag.current,
      onLevel: (r) => { setLv((p) => [...p.slice(-47), r]); setBeat(Math.floor((performance.now() - t0) / (unit * 1000))); } });
    setPhase("busy");
    const heard = sr ? await sr.stop() : "";
    const metrics = analyse(frames, noise, l!.rule === "ghunnah" ? savedUnit() ?? unit : unit);
    if (l!.rule === "madd") {
      // count in the learner's own harakah (pace of their short syllables, blended with what Jawd learned before)
      const text = l!.ayat.map(ayah).join(" ");
      const md = maddCounts(frames, noise, Math.max(1, (text.match(/[\u064B-\u0650]/g) ?? []).length), 2, [], savedUnit() ?? unit);
      metrics.sustainCounts = l!.id === "madd-tabii" ? md.firstCounts : l!.id === "madd-lazim" ? md.lateCounts : md.endCounts;
      metrics.sustainSec = metrics.sustainCounts * md.unit;
      saveUnit(md.unit);
    }
    const s = score(l!, metrics);
    const diff = sr && heard ? wordDiff(l!.ayat.map(ayah).join(" "), heard) : null;
    setM(metrics); setStars(s); setMissed(diff ? diff.missed : null);
    if (s > 0) { award(l!.id, s); setShowCele(true); }
    setPhase("done");
    const measured = l!.rule === "madd" ? { longestStretchCounts: +metrics.sustainCounts.toFixed(1) } : l!.rule === "ghunnah" ? { nasalHumCounts: +metrics.nasalCounts.toFixed(1) }
      : l!.rule === "qalqalah" ? { bounceDetected: metrics.qalqalah.detected, bounceStrength: +metrics.qalqalah.strength.toFixed(1) } : { pauses: metrics.pauses, expectedPauses: l!.expectedPauses };
    const fb = ruleFeedback(l!, metrics, s, ar);
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, rule: l!.rule, title: l!.title.en, ayah: l!.ayat.map(ayah).join(" "), focus: l!.focus, target: l!.target ?? l!.expectedPauses, measured, missed: diff?.missed ?? [], stars: s }) });
      const j = await r.json(); setCoach(r.ok && j.feedback ? { text: j.feedback, ai: true } : { text: fb, ai: false });
    } catch { setCoach({ text: fb, ai: false }); }
  }

  const value = m ? (l.rule === "madd" ? `${m.sustainCounts.toFixed(1)} ${ar ? "حركات" : "counts"}` : l.rule === "ghunnah" ? `${m.nasalCounts.toFixed(1)} ${ar ? "حركات" : "counts"}`
    : l.rule === "qalqalah" ? (m.qalqalah.detected ? (ar ? "قلقلة واضحة ✓" : "Bounce heard ✓") : (ar ? "لا قلقلة" : "No bounce")) : `${m.pauses}/${l.expectedPauses} ${ar ? "وقفات" : "stops"}`) : "";
  const goal = l.target ? `${l.target.join(" / ")} ${ar ? "حركات" : "counts"}` : l.expectedPauses ? `${l.expectedPauses} ${ar ? "وقفات" : "stops"}` : ar ? "قلقلة عند الوقف" : "Bounce at the stop";
  const hl = m ? (l.rule === "madd" ? m.sustainRange : l.rule === "ghunnah" ? m.nasalRange : l.rule === "qalqalah" ? [m.envelope.length - 8, m.envelope.length] : null) : null;
  const text = l.ayat.map(ayah).join(" ۝ ");
  const i = text.indexOf(l.focus);

  return (
    <div className="pt-5">
      <div className="flex items-center gap-3">
        <Link href="/" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Back"><Icon name="x" className="h-5 w-5" /></Link>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-mint transition-all" style={{ width: phase === "done" ? "100%" : phase === "rec" ? "50%" : "8%" }} /></div>
      </div>
      <section className="hero mt-4 p-6" style={{ ["--h" as string]: u.color, ["--lip" as string]: u.lip }}>
        <span className="rounded-full bg-white/25 px-3 py-0.5 text-xs font-extrabold">{u.title[lang]}</span>
        <h1 className="mt-1 text-3xl font-extrabold">{l.title[lang]}</h1>
        <p className="quran mt-3 text-center text-3xl leading-loose text-white sm:text-4xl">
          {i < 0 ? text : <>{text.slice(0, i)}<span className="rounded-xl bg-sun px-2 text-night">{l.focus}</span>{text.slice(i + l.focus.length)}</>}
        </p>
        <p className="mt-3 text-white/90">{l.how[lang]}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button onClick={() => new Audio(audioUrl(l.ayat[0])).play().catch(() => {})} className="btn btn-glass"><Icon name="play" className="h-4 w-4" />{ar ? "استمع (الحصري)" : "Listen (Al-Husary)"}</button>
          <span className="rounded-full bg-black/20 px-3 py-1.5 text-sm font-bold">{ar ? "الهدف: " : "Goal: "}{goal}</span>
        </div>
      </section>

      {!ready ? (
        <div className="glass mt-5"><PermissionGate kind="mic" state={perm} onAllow={allow} /></div>
      ) : (
        <div className="glass mt-5 p-6 text-center">
          {timed && (
            <div className="mb-4 flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
              <span className="text-lilac">{ar ? "طول الحركة:" : "Count speed:"}</span>
              {(Object.keys(TEMPO) as Tempo[]).map((k) => <button key={k} disabled={phase === "rec"} onClick={() => setTempo(k)} className={`rounded-full px-3 py-1.5 ${tempo === k ? "bg-sun text-night" : "bg-white/10"}`}>{ar ? { slow: "بطيء", medium: "متوسط", fast: "سريع" }[k] : k[0].toUpperCase() + k.slice(1)}</button>)}
            </div>
          )}
          {phase === "rec" ? (
            <div className="flex flex-col items-center">
              {timed && <div className="mb-3 flex gap-2" aria-hidden>{Array.from({ length: 6 }).map((_, k) => <span key={k} className={`grid h-9 w-9 place-items-center rounded-full text-sm font-extrabold transition ${k === beat % 6 ? "scale-125 bg-sun text-night" : "bg-white/10"}`}>{k + 1}</span>)}</div>}
              <div className="mb-4 flex h-16 items-center gap-[3px]" aria-hidden>
                {Array.from({ length: 48 }).map((_, k) => { const v = lv[k - (48 - lv.length)] ?? 0; return <span key={k} className="w-1.5 rounded-full bg-mint" style={{ height: `${Math.max(4, Math.min(64, v * 900))}px`, opacity: v ? 1 : 0.25 }} />; })}
              </div>
              <button onClick={() => (stopFlag.current.stop = true)} aria-label="Stop" className="grid h-20 w-20 place-items-center rounded-full border-4 border-pink bg-white/10"><span className="h-7 w-7 rounded-lg bg-pink" /></button>
              <p className="mt-2 text-sm text-lilac">{ar ? "اقرأ الآن، وسيتوقف تلقائيًا عند الصمت" : "Recite now. It stops by itself when you go quiet."}</p>
            </div>
          ) : phase === "busy" ? <p className="bob text-lg font-bold">{ar ? "جارٍ التحليل…" : "Checking your recitation…"}</p> : (
            <div className="flex flex-col items-center gap-2">
              <button onClick={record} aria-label="Record" className="grid h-24 w-24 place-items-center rounded-full bg-gradient-to-b from-[#ff74b5] to-[#ff3d94] text-white shadow-[0_6px_0_#b81d66,0_0_0_10px_#ff4fa033] transition hover:scale-105 active:translate-y-1"><Icon name="mic" className="h-11 w-11" /></button>
              <span className="font-extrabold">{phase === "done" ? (ar ? "حاول مجددًا" : "Try again") : (ar ? "اضغط وابدأ القراءة" : "Tap and recite")}</span>
            </div>
          )}
        </div>
      )}

      {m && phase === "done" && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="glass p-5">
            <h2 className="text-sm font-extrabold text-lilac">{ar ? "ما قاسه جود" : "What Jawd measured"}</h2>
            <p className="mt-1 text-3xl font-extrabold text-sun">{value}</p>
            <Envelope env={m.envelope} thr={m.threshold} hl={hl as [number, number] | null} />
            <p className="mt-2 text-sm">{missed === null ? (ar ? "فحص الكلمات يحتاج كروم" : "Word check needs Chrome") : missed.length === 0 ? (ar ? "✓ سُمعت كل الكلمات" : "✓ Every word heard") : <>{ar ? "كلمات فائتة: " : "Missed: "}<span className="quran text-xl text-pink">{missed.join("، ")}</span></>}</p>
          </div>
          <div className="hero p-5">
            <h2 className="flex items-center gap-2 font-extrabold"><img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" />{ar ? "المدرّب" : "Coach"}{coach?.ai && <span className="rounded-full bg-white/20 px-2 text-xs">AI · Nebius</span>}</h2>
            <p className="mt-2">{coach ? coach.text : "…"}</p>
          </div>
        </div>
      )}
      {stars === 0 && phase === "done" && <p className="mt-4 text-center font-bold text-pink">{ar ? "لم نسمعك جيدًا. اقترب من المايك." : "We couldn't hear you well. Move closer to the mic."}</p>}
      {showCele && m && (
        <Celebration stars={stars} onRetry={() => { setShowCele(false); record(); }} nextHref={next ? `/${next.kind}/${next.id}` : undefined}
          rows={[{ label: ar ? "النتيجة" : "Result", value }, { label: ar ? "الهدف" : "Goal", value: goal }, { label: "XP", value: `+${stars * 10 + 5}` }]}>
          <button onClick={() => setShowCele(false)} className="btn btn-glass mt-4 w-full">{ar ? "عرض التفاصيل وملاحظات المدرّب" : "See details & coach tips"}</button>
        </Celebration>
      )}
    </div>
  );
}

function Envelope({ env, thr, hl }: { env: number[]; thr: number; hl: [number, number] | null }) {
  const max = Math.max(...env, thr * 2, 1e-3), w = 300, h = 70, bw = w / Math.max(env.length, 1);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 w-full" role="img" aria-label="Loudness over time">
      {hl && hl[1] > hl[0] && <rect x={hl[0] * bw} y={0} width={(hl[1] - hl[0]) * bw} height={h} rx="6" fill="#ffc83d33" />}
      {env.map((v, i) => { const bh = Math.max(1, (v / max) * (h - 4)); return <rect key={i} x={i * bw} y={h - bh} width={Math.max(1, bw - 0.6)} height={bh} rx={0.8} fill={v > thr ? "#3ee0a1" : "#ffffff30"} />; })}
    </svg>
  );
}

function ruleFeedback(l: ReciteLevel, m: Metrics, s: number, ar: boolean) {
  if (s === 0) return ar ? "لم نسمع صوتًا كافيًا. اقترب من المايك واقرأ بوضوح." : "We didn't hear enough. Move closer to the mic and recite clearly.";
  const tgt = (l.target ?? [2]).reduce((a, b) => (Math.abs(b - m.sustainCounts) < Math.abs(a - m.sustainCounts) ? b : a));
  if (l.rule === "madd") { const c = m.sustainCounts; return s === 3 ? (ar ? `أحسنت! ${c.toFixed(1)} حركات، قريب جدًا من ${tgt}.` : `Great! ${c.toFixed(1)} counts, right on ${tgt}.`) : c < tgt ? (ar ? `مددت ${c.toFixed(1)} فقط. أطل المد حتى ${tgt} مع العدّاد.` : `You held ${c.toFixed(1)}. Stretch to ${tgt}, following the counter.`) : (ar ? `مددت ${c.toFixed(1)}، أطول من اللازم. قصّر إلى ${tgt}.` : `You held ${c.toFixed(1)}, a bit long. Aim for ${tgt}.`); }
  if (l.rule === "ghunnah") return m.nasalCounts < 1.5 ? (ar ? "الغنّة قصيرة. أبقِ الصوت في الأنف حركتين." : "The ghunnah was short. Keep the hum in your nose for 2 counts.") : (ar ? "غنّة جميلة! حافظ عليها حركتين." : "Lovely ghunnah! Keep it at about 2 counts.");
  if (l.rule === "qalqalah") return m.qalqalah.detected ? (ar ? "قلقلة واضحة عند الدال!" : "Clear qalqalah on the dal!") : (ar ? "لم نسمع الارتداد. أغلق على الدال ثم أطلقه بنبرة خفيفة." : "No bounce heard. Close on the dal, then release it with a small echo.");
  return m.pauses === l.expectedPauses ? (ar ? "وقفاتك في مكانها. ما شاء الله!" : "Your stops were in the right places. Ma sha Allah!") : m.pauses > (l.expectedPauses ?? 0) ? (ar ? "توقفت أكثر من اللازم. لا تقف في وسط الآية." : "You paused too often. Don't stop mid-ayah.") : (ar ? "لم تقف عند نهاية كل آية." : "You didn't stop at every ayah end.");
}
