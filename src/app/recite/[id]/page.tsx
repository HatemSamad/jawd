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
import { bumpRow, sfx } from "@/lib/sfx";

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
  const [row, setRow] = useState(0);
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
      onLevel: (r) => { setLv((p) => [...p.slice(-47), r]); setBeat(Math.floor((performance.now() - t0) / ((savedUnit() ?? 0.32) * 1000))); } });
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
    if (s > 0) award(l!.id, s);
    setRow(bumpRow(s));
    if (s === 3) sfx.correct(); else if (s === 2) sfx.almost(); else sfx.wrong();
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
  // One plain instruction: what to do, and for how many counts.
  const tg = l.target ?? [];
  const N = timed ? Math.max(2, ...tg) : 0;
  const counts = tg.length > 1 ? (ar ? `${tg.join(" أو ")} حركات` : `${tg.slice(0, -1).join(", ")} or ${tg[tg.length - 1]} counts`) : (ar ? `${tg[0] ?? 2} حركات` : `${tg[0] ?? 2} counts`);
  const todo = l.rule === "madd" ? (ar ? `امدد الحرف في «${l.focus}» ${counts}.` : `Hold the stretch in «${l.focus}» for ${counts}.`)
    : l.rule === "ghunnah" ? (ar ? `أبقِ الغنّة في «${l.focus}» ${counts}.` : `Keep the nasal hum in «${l.focus}» for ${counts}.`) : l.how[lang];
  const pace = ar ? "عُدّ مع النقاط: كل نقطة حركة واحدة." : "Count along with the dots: one dot is one count.";
  const Dots = ({ n, lit, size = "h-9 w-9" }: { n: number; lit: number; size?: string }) => (
    <div className="flex flex-wrap justify-center gap-3" aria-label={`${lit} of ${n}`}>
      {Array.from({ length: n }).map((_, k) => <span key={k} className={`${size} rounded-full border-2 transition-colors duration-300 ${k < lit ? "border-sun bg-sun" : "border-white/30 bg-transparent"} ${tg.length > 1 && tg.includes(k + 1) ? "ring-2 ring-mint ring-offset-2 ring-offset-[#14053f]" : ""}`} />)}
    </div>
  );
  const Ayah = () => (
    <p className="quran text-center text-xl leading-loose text-lilac sm:text-2xl" dir="rtl">
      {i < 0 ? text : <>{text.slice(0, i)}<span className="rounded-lg bg-sun/25 px-1.5 text-sun">{l.focus}</span>{text.slice(i + l.focus.length)}</>}
    </p>
  );
  const Word = () => (
    <div className="frame"><div className="grid justify-items-center gap-1 px-4 py-6 text-center">
      <p className="quran text-6xl leading-[1.6] sm:text-7xl" dir="rtl">{l.focus}</p>
      <Ayah />
    </div></div>
  );
  // the pace dots fill one by one at the learner's harakah, then rest for two beats and start again
  const lit = beat % (N + 2) < N ? (beat % (N + 2)) + 1 : N;

  return (
    <div className="mx-auto max-w-xl pt-4 pb-56">
      <StepBar step={step} labels={labels} />

      {stage === "listen" && (
        <div className="pop mt-6 grid gap-5">
          <h1 className="text-center text-xl font-semibold">{l.title[lang]}</h1>
          <Word />
          <Guide text={`${ar ? "استمع أولًا للشيخ مشاري." : "First, listen to Sheikh Mishary."} ${todo}`} ar={ar} />
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={listenAyah} className="btn btn-glass min-h-[68px] text-lg"><Icon name="play" className="h-5 w-5" />{ar ? "استمع" : "Listen"}</button>
            <BigButton icon="mic" onClick={() => setStage("try")}>{ar ? "دوري" : "My turn"}</BigButton>
          </div>
        </div>
      )}

      {stage === "try" && (
        <div className="pop mt-6 grid gap-5">
          <Word />
          {!ready ? (
            <>
              <Guide text={ar ? "يحتاج جود أن يسمعك. اضغط الزر ثم «Allow»." : "Jawd needs to hear you. Press the button, then press Allow."} ar={ar} />
              <div className="glass"><PermissionGate kind="mic" state={perm} onAllow={allow} /></div>
            </>
          ) : (
            <div className="glass grid justify-items-center gap-4 p-6 text-center">
              {phase === "rec" ? (
                <>
                  <p className="text-lg font-medium">{todo}</p>
                  {timed && <><Dots n={N} lit={lit} /><p className="text-sm text-lilac">{pace}</p></>}
                  <button onClick={() => (stopFlag.current.stop = true)} aria-label="Stop" className="grid h-20 w-20 place-items-center rounded-full bg-sun"><span className="h-6 w-6 rounded-md bg-night" /></button>
                  <p className="text-sm text-lilac">{ar ? "سأتوقف وحدي عندما تسكت" : "I'll stop by myself when you're quiet"}</p>
                </>
              ) : phase === "busy" ? <p className="py-10 text-xl font-medium">{ar ? "جود يستمع لقراءتك…" : "Jawd is checking your recitation…"}</p> : (
                <>
                  {m && phase === "done" && timed ? (
                    <div className="grid w-full gap-3">
                      <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-lilac">{ar ? "مددت" : "You held"}</span><Dots n={N} lit={Math.round(l.rule === "madd" ? m.sustainCounts : m.nasalCounts)} size="h-6 w-6" /></div>
                      <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-lilac">{ar ? "الهدف" : "Goal"}</span><span className="text-sm font-semibold">{counts}</span></div>
                    </div>
                  ) : <p className="text-lg font-medium">{todo}</p>}
                  <button onClick={record} aria-label="Record" className="grid h-24 w-24 place-items-center rounded-full bg-sun text-night transition active:scale-95"><Icon name="mic" className="h-10 w-10" /></button>
                  <span className="text-lg font-semibold">{phase === "done" ? (ar ? "حاول مرة أخرى" : "Try again") : (ar ? "اضغط واقرأ" : "Tap and recite")}</span>
                  <button onClick={listenAyah} className="btn btn-glass min-h-[44px] text-sm"><Icon name="play" className="h-4 w-4" />{ar ? "استمع مرة أخرى" : "Listen again"}</button>
                </>
              )}
            </div>
          )}

          {m && phase === "done" && (
            <details className="glass p-4">
              <summary className="cursor-pointer text-sm font-semibold text-lilac">{ar ? "ما قاسه جود (للكبار)" : "What Jawd measured (for grown-ups)"}</summary>
              <p className="mt-2 text-2xl font-semibold text-sun">{value}</p>
              <Envelope env={m.envelope} thr={m.threshold} hl={hl as [number, number] | null} />
              <p className="mt-2 text-sm">{missed === null ? (ar ? "فحص الكلمات يحتاج كروم" : "Word check needs Chrome") : missed.length === 0 ? (ar ? "سُمعت كل الكلمات ✓" : "Every word heard ✓") : <>{ar ? "كلمات فائتة: " : "Missed: "}<span className="quran text-xl text-pink">{missed.join("، ")}</span></>}</p>
              {coach?.ai && <p className="mt-2 text-xs text-lilac">{ar ? "ملاحظات المدرّب: Nebius AI" : "Coach feedback: Nebius AI"}</p>}
            </details>
          )}
          {stars === 0 && phase === "done" && <p className="text-center font-medium text-pink">{ar ? "لم نسمعك جيدًا. اقترب من المايك." : "We couldn't hear you well. Move closer to the mic."}</p>}
        </div>
      )}

      {m && phase === "done" && !showCele && (
        <div role="status" className={`pop fixed inset-x-0 bottom-0 z-30 border-t-2 px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] ${stars === 3 ? "border-mint bg-[#0f3b33]" : stars === 2 ? "border-sun bg-[#3b2a07]" : "border-pink bg-[#3b0a25]"}`}>
          <div className="mx-auto max-w-xl">
            <div className={`flex items-center gap-2 text-2xl font-extrabold ${stars === 3 ? "text-mint" : stars === 2 ? "text-sun" : "text-pink"}`}>
              <span className={`grid h-9 w-9 place-items-center rounded-full ${stars === 3 ? "bg-mint" : stars === 2 ? "bg-sun" : "bg-pink"} text-night`}><Icon name={stars >= 2 ? "check" : "x"} className="h-5 w-5" /></span>
              {stars === 3 ? (ar ? "ممتاز!" : "Excellent!") : stars === 2 ? (ar ? "قريب جدًا!" : "Almost!") : (ar ? "ليس بعد" : "Not yet")}
              {row >= 2 && <span className="ms-auto flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-sm text-sun"><Icon name="fire" className="h-4 w-4" />{row}</span>}
            </div>
            <p className="mt-1.5 text-base text-white/90">{coach ? coach.text : ruleFeedback(l, m, stars, ar)}</p>
            {coach?.ai && <p className="mt-1 text-xs text-white/50">{ar ? "شرح المدرّب: Nebius AI" : "Explained by the Nebius AI coach"}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={record} className="btn btn-glass">{ar ? "حاول مرة أخرى" : "Try again"}</button>
              <button onClick={() => (stars > 0 ? setShowCele(true) : record())} className={`btn ${stars === 3 ? "bg-mint text-night" : stars === 2 ? "btn-sun" : "btn-pink"}`}>{stars > 0 ? (ar ? "متابعة" : "Continue") : (ar ? "مرة أخرى" : "Again")}</button>
            </div>
          </div>
        </div>
      )}

      {showCele && m && (
        <Celebration stars={stars} row={row} onRetry={() => { setShowCele(false); record(); }} nextHref={next ? `/${next.kind}/${next.id}` : undefined}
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
      {hl && hl[1] > hl[0] && <rect x={hl[0] * bw} y={0} width={(hl[1] - hl[0]) * bw} height={h} rx="6" fill="#B8902F33" />}
      {env.map((v, i) => { const bh = Math.max(1, (v / max) * (h - 4)); return <rect key={i} x={i * bw} y={h - bh} width={Math.max(1, bw - 0.6)} height={bh} rx={0.8} fill={v > thr ? "#2E7D57" : "#ffffff30"} />; })}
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
