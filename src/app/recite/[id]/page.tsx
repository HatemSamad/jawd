"use client";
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
import { BigButton, Guide, StepBar } from "@/components/KidSteps";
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
  const [tempo] = useState<Tempo>("medium");
  const [phase, setPhase] = useState<"idle" | "rec" | "busy" | "done">("idle");
  const [stage, setStage] = useState<"listen" | "try">("listen");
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
  const unit = TEMPO[tempo]; // only the beat dots; madd counts use the learned harakah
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

  const step: 0 | 1 | 2 = phase === "done" ? 2 : stage === "listen" ? 0 : 1;
  const labels: [string, string, string] = ar ? ["استمع", "دورك", "النجوم"] : ["Listen", "Your turn", "Stars"];
  const listenAyah = () => new Audio(audioUrl(l.ayat[0])).play().catch(() => {});
  const Ayah = ({ big }: { big?: boolean }) => (
    <p className={`quran text-center leading-loose text-white ${big ? "text-4xl sm:text-5xl" : "text-2xl sm:text-3xl"}`} dir="rtl">
      {i < 0 ? text : <>{text.slice(0, i)}<span className="rounded-xl bg-sun px-2 text-night">{l.focus}</span>{text.slice(i + l.focus.length)}</>}
    </p>
  );

  return (
    <div className="mx-auto max-w-3xl pt-4">
      <StepBar step={step} labels={labels} />

      {stage === "listen" && (
        <div className="pop mt-5 grid gap-4">
          <section className="hero p-5" style={{ ["--h" as string]: u.color, ["--lip" as string]: u.lip }}>
            <div className="flex items-center justify-between gap-2"><h1 className="text-2xl font-extrabold sm:text-3xl">{l.title[lang]}</h1><span className="rounded-full bg-black/20 px-3 py-1 text-sm font-bold">{ar ? "الهدف: " : "Goal: "}{goal}</span></div>
            <div className="mt-3"><Ayah big /></div>
          </section>
          <Guide text={`${ar ? "استمع أولًا للشيخ مشاري." : "First, listen to Sheikh Mishary."} ${l.how[lang]}`} ar={ar} />
          <div className="grid gap-3 sm:grid-cols-2">
            <BigButton icon="play" tone="mint" onClick={listenAyah}>{ar ? "استمع" : "Listen"}</BigButton>
            <BigButton icon="mic" tone="pink" onClick={() => setStage("try")}>{ar ? "دوري!" : "My turn!"}</BigButton>
          </div>
        </div>
      )}

      {stage === "try" && (
        <div className="pop mt-5 grid gap-4">
          <div className="glass p-4"><Ayah /></div>
          {!ready ? (
            <>
              <Guide text={ar ? "يحتاج جود أن يسمعك. اضغط الزر ثم «Allow»." : "Jawd needs to hear you. Press the button, then press Allow."} ar={ar} />
              <div className="glass"><PermissionGate kind="mic" state={perm} onAllow={allow} /></div>
            </>
          ) : (
            <div className="glass grid justify-items-center gap-3 p-6 text-center">
              {phase === "rec" ? (
                <>
                  {timed && <div className="flex gap-2" aria-hidden>{Array.from({ length: 6 }).map((_, k) => <span key={k} className={`grid h-11 w-11 place-items-center rounded-full text-lg font-extrabold transition ${k === beat % 6 ? "scale-125 bg-sun text-night" : "bg-white/10"}`}>{k + 1}</span>)}</div>}
                  <div className="flex h-16 items-center gap-[3px]" aria-hidden>
                    {Array.from({ length: 48 }).map((_, k) => { const v = lv[k - (48 - lv.length)] ?? 0; return <span key={k} className="w-1.5 rounded-full bg-mint" style={{ height: `${Math.max(4, Math.min(64, v * 900))}px`, opacity: v ? 1 : 0.25 }} />; })}
                  </div>
                  <button onClick={() => (stopFlag.current.stop = true)} aria-label="Stop" className="grid h-28 w-28 place-items-center rounded-full border-4 border-pink bg-white/10"><span className="h-10 w-10 rounded-xl bg-pink" /></button>
                  <p className="text-lg font-extrabold">{ar ? "اقرأ الآن… سأتوقف وحدي عندما تسكت" : "Recite now… I'll stop by myself when you're quiet"}</p>
                </>
              ) : phase === "busy" ? <p className="bob py-10 text-2xl font-extrabold">{ar ? "جود يستمع لقراءتك…" : "Jawd is checking your recitation…"}</p> : (
                <>
                  <button onClick={record} aria-label="Record" className="grid h-36 w-36 place-items-center rounded-full bg-gradient-to-b from-[#ff74b5] to-[#ff3d94] text-white shadow-[0_8px_0_#b81d66,0_0_0_14px_#ff4fa033] transition hover:scale-105 active:translate-y-1"><Icon name="mic" className="h-16 w-16" /></button>
                  <span className="text-2xl font-extrabold">{phase === "done" ? (ar ? "حاول مرة أخرى" : "Try again") : (ar ? "اضغط واقرأ" : "Tap and recite")}</span>
                  <button onClick={listenAyah} className="btn btn-glass text-sm"><Icon name="play" className="h-4 w-4" />{ar ? "استمع مرة أخرى" : "Listen again"}</button>
                </>
              )}
            </div>
          )}

          {m && phase === "done" && (
            <>
              <div className="hero p-5">
                <h2 className="flex items-center gap-2 font-extrabold"><img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" />{ar ? "المدرّب" : "Coach"}{coach?.ai && <span className="rounded-full bg-white/20 px-2 text-xs">AI · Nebius</span>}</h2>
                <p className="mt-2 text-lg">{coach ? coach.text : "…"}</p>
              </div>
              <details className="glass p-4">
                <summary className="cursor-pointer text-sm font-extrabold text-lilac">{ar ? "🔍 ما قاسه جود (للكبار)" : "🔍 What Jawd measured (for grown-ups)"}</summary>
                <p className="mt-2 text-3xl font-extrabold text-sun">{value}</p>
                <Envelope env={m.envelope} thr={m.threshold} hl={hl as [number, number] | null} />
                <p className="mt-2 text-sm">{missed === null ? (ar ? "فحص الكلمات يحتاج كروم" : "Word check needs Chrome") : missed.length === 0 ? (ar ? "✓ سُمعت كل الكلمات" : "✓ Every word heard") : <>{ar ? "كلمات فائتة: " : "Missed: "}<span className="quran text-xl text-pink">{missed.join("، ")}</span></>}</p>
              </details>
            </>
          )}
          {stars === 0 && phase === "done" && <p className="text-center text-lg font-bold text-pink">{ar ? "لم نسمعك جيدًا. اقترب من المايك." : "We couldn't hear you well. Move closer to the mic."}</p>}
        </div>
      )}

      {showCele && m && (
        <Celebration stars={stars} onRetry={() => { setShowCele(false); record(); }} nextHref={next ? `/${next.kind}/${next.id}` : undefined}
          rows={[{ label: ar ? "النتيجة" : "Result", value }, { label: ar ? "الهدف" : "Goal", value: goal }, { label: "XP", value: `+${stars * 10 + 5}` }]}>
          <button onClick={() => setShowCele(false)} className="btn btn-glass mt-4 w-full">{ar ? "ملاحظات المدرّب" : "See the coach's tips"}</button>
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
