"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { audioUrl, ayah, level, LEVELS, type ReciteLevel } from "@/data/lessons";
import { analyse, FRAME_MS, openMic, score, speech, wordDiff, type Frame, type Metrics } from "@/lib/audio";
import { useLang } from "@/lib/i18n";
import { award } from "@/lib/progress";
import Stars from "@/components/Stars";
import Confetti, { StatRows } from "@/components/Confetti";

const TEMPO = { slow: 0.6, medium: 0.45, fast: 0.33 } as const;
type Tempo = keyof typeof TEMPO;

export default function RecitePage() {
  const { id } = useParams<{ id: string }>();
  const l = level(id) as ReciteLevel | undefined;
  const { t, lang } = useLang();
  const [tempo, setTempo] = useState<Tempo>("medium");
  const [phase, setPhase] = useState<"idle" | "quiet" | "rec" | "busy" | "done" | "error">("idle");
  const [beat, setBeat] = useState(0);
  const [m, setM] = useState<Metrics | null>(null);
  const [stars, setStars] = useState(0);
  const [missed, setMissed] = useState<string[] | null>(null);
  const [srOk, setSrOk] = useState(true);
  const [live, setLive] = useState<number[]>([]);
  const [dur, setDur] = useState(0);
  const [coach, setCoach] = useState<{ text: string; ai: boolean } | null>(null);
  const stopRef = useRef<() => void>(() => {});
  useEffect(() => () => stopRef.current(), []);

  if (!l || l.kind !== "recite") return <p className="pt-10">Not found</p>;
  const text = l.ayat.map(ayah).join(" ۝ ");
  const nextId = LEVELS[LEVELS.findIndex((x) => x.id === l.id) + 1]?.id;
  const next = nextId ? level(nextId) : undefined;
  const unit = TEMPO[tempo];

  async function record() {
    setM(null); setCoach(null); setLive([]); setMissed(null); setStars(0);
    try {
      const mic = await openMic();
      const sr = speech(); setSrOk(!!sr);
      const frames: Frame[] = []; let noise = 0, nN = 0;
      setPhase("quiet");
      const t0 = performance.now();
      let started = false;
      const iv = setInterval(() => {
        const f = mic.sample(), el = performance.now() - t0;
        if (el < 800) { noise += f.rms; nN++; return; }
        if (!started) { started = true; setPhase("rec"); sr?.start(); }
        frames.push(f);
        setLive((p) => [...p.slice(-39), f.rms]);
        setBeat(Math.floor((el - 800) / (unit * 1000)));
        if (frames.length * FRAME_MS > 25000) finish();
      }, FRAME_MS);
      let done = false;
      const finish = async () => {
        if (done) return; done = true;
        clearInterval(iv); mic.close(); setPhase("busy");
        const heard = sr ? await sr.stop() : "";
        const metrics = analyse(frames, noise / Math.max(nN, 1), unit);
        const s = score(l!, metrics);
        const diff = sr && heard ? wordDiff(l!.ayat.map(ayah).join(" "), heard) : null;
        setM(metrics); setStars(s); setDur((frames.length * FRAME_MS) / 1000); setMissed(diff ? diff.missed : null);
        if (s > 0) award(l!.id, s);
        setPhase("done");
        const measured = l!.rule === "madd" ? { longestStretchCounts: +metrics.sustainCounts.toFixed(1), seconds: +metrics.sustainSec.toFixed(2) }
          : l!.rule === "ghunnah" ? { nasalHumCounts: +metrics.nasalCounts.toFixed(1), seconds: +metrics.nasalSec.toFixed(2) }
          : l!.rule === "qalqalah" ? { bounceDetected: metrics.qalqalah.detected, bounceStrength: +metrics.qalqalah.strength.toFixed(1), bounceMs: metrics.qalqalah.burstMs }
          : { pauses: metrics.pauses, expectedPauses: l!.expectedPauses, pauseMs: metrics.pauseList };
        const fallback = ruleFeedback(l!, metrics, s, lang);
        try {
          const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ lang, rule: l!.rule, title: l!.title.en, ayah: l!.ayat.map(ayah).join(" "), focus: l!.focus, target: l!.target ?? l!.expectedPauses, measured, missed: diff?.missed ?? [], stars: s }) });
          const j = await r.json();
          setCoach(r.ok && j.feedback ? { text: j.feedback, ai: true } : { text: fallback, ai: false });
        } catch { setCoach({ text: fallback, ai: false }); }
      };
      stopRef.current = () => { if (!done) { done = true; clearInterval(iv); mic.close(); } };
      (window as unknown as { __jawdStop?: () => void }).__jawdStop = finish;
    } catch (e) { console.error(e); setPhase("error"); }
  }
  const stop = () => (window as unknown as { __jawdStop?: () => void }).__jawdStop?.();

  const hl = m ? (l.rule === "madd" ? m.sustainRange : l.rule === "ghunnah" ? m.nasalRange : l.rule === "qalqalah" ? [m.envelope.length - 8, m.envelope.length] : null) : null;
  const value = m ? (l.rule === "madd" ? `${m.sustainCounts.toFixed(1)} ${t("counts")}` : l.rule === "ghunnah" ? `${m.nasalCounts.toFixed(1)} ${t("counts")}`
    : l.rule === "qalqalah" ? (m.qalqalah.detected ? (lang === "ar" ? "قلقلة واضحة ✓" : "Bounce detected ✓") : (lang === "ar" ? "لم تُسمع قلقلة" : "No bounce heard")) : `${m.pauses} / ${l.expectedPauses} ${t("pauses")}`) : "";
  const goal = l.target ? `${lang === "ar" ? "الهدف" : "Goal"}: ${l.target.join(" / ")} ${t("counts")}` : l.expectedPauses ? `${lang === "ar" ? "الهدف" : "Goal"}: ${l.expectedPauses} ${t("pauses")}` : "";

  return (
    <div className="pt-6">
      <Link href="/" className="text-sm text-muted hover:text-jade">← {t("back")}</Link>
      <h1 className="mt-3 text-2xl font-bold">{l.title[lang]}</h1>
      <div className="card mt-4 p-4">
        <p className="quran text-center text-3xl leading-loose">{highlight(text, l.focus)}</p>
        <audio controls src={audioUrl(l.ayat[0])} className="mt-3 w-full" preload="none" aria-label={t("listen")} />
        {l.ayat.length > 1 && <p className="mt-1 text-xs text-muted">{t("listen")}: {lang === "ar" ? "الآية الأولى" : "first ayah"}</p>}
        <h2 className="mt-4 text-sm font-semibold text-muted">{t("howTo")}</h2>
        <p>{l.how[lang]}</p>
      </div>

      <div className="card mt-4 p-5 text-center">
        {(l.rule === "madd" || l.rule === "ghunnah") && (
          <div className="mb-4 flex items-center justify-center gap-2 text-sm">
            <span className="text-muted">{t("tempo")}:</span>
            {(Object.keys(TEMPO) as Tempo[]).map((k) => (
              <button key={k} onClick={() => setTempo(k)} disabled={phase === "rec"} className={`rounded-full px-3 py-1.5 ${tempo === k ? "bg-jade text-white" : "btn-ghost"}`}>{t(k)}</button>
            ))}
          </div>
        )}
        {phase === "rec" && (l.rule === "madd" || l.rule === "ghunnah") && (
          <div className="mb-3 flex justify-center gap-1.5" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => <span key={i} className={`h-3 w-3 rounded-full transition ${i === beat % 8 ? "scale-125 bg-gold" : "bg-line"}`} />)}
          </div>
        )}
        {phase === "idle" || phase === "done" || phase === "error" ? (
          <div className="flex flex-col items-center gap-2">
            <button onClick={record} aria-label={t("record")} className="grid h-20 w-20 place-items-center rounded-full bg-rose text-3xl text-white shadow-[0_0_0_8px_color-mix(in_srgb,var(--color-rose)_18%,transparent)] transition hover:scale-105">🎙</button>
            <span className="text-sm font-semibold">{phase === "done" ? t("tryAgain") : t("record")}</span>
          </div>
        ) : phase === "quiet" ? <p className="font-semibold text-muted">{t("quiet")}</p>
          : phase === "rec" ? (
            <div className="flex flex-col items-center">
              <p className="mb-2 text-lg font-semibold text-rose">● {t("recite")}</p>
              <div className="mb-4 flex h-16 items-center gap-[3px]" aria-hidden>
                {Array.from({ length: 40 }).map((_, i) => { const v = live[i - (40 - live.length)] ?? 0; return <span key={i} className="w-1.5 rounded-full bg-jade transition-[height] duration-75" style={{ height: `${Math.max(4, Math.min(64, v * 900))}px`, opacity: v ? 1 : 0.25 }} />; })}
              </div>
              <button onClick={stop} aria-label={t("stop")} className="grid h-20 w-20 place-items-center rounded-full border-4 border-rose bg-card"><span className="h-7 w-7 rounded-md bg-rose" /></button>
            </div>
          ) : <p className="text-muted">{t("analysing")}</p>}
        {phase === "error" && <p className="mt-3 text-rose">{lang === "ar" ? "تعذّر تشغيل المايك." : "Couldn't access the microphone."}</p>}
        <p className="mt-3 text-xs text-muted">{t("privacy")}</p>
      </div>

      {m && phase === "done" && (
        <div className="mt-4 grid gap-4">
          <div className="card relative overflow-hidden p-5 text-center pop">
            {stars === 3 && <Confetti />}
            <Stars n={stars} big />
            {stars > 0 && <p className="mt-2 text-2xl font-bold">{stars === 3 ? t("great") : stars === 2 ? (lang === "ar" ? "جيد جدًا!" : "Nice work!") : (lang === "ar" ? "بداية جيدة، حاول مرة أخرى" : "Good start, try again")}</p>}
            {stars > 0 && <StatRows rows={[
              { icon: "⭐", label: t("xp"), value: `+${stars * 10 + 5}` },
              { icon: "🎯", label: lang === "ar" ? "النتيجة" : "Result", value } ,
              { icon: "⏱", label: lang === "ar" ? "المدة" : "Time", value: `${dur.toFixed(1)}s` },
            ]} />}
            {stars === 0 && <p className="mt-2 text-muted">{lang === "ar" ? "لم نسمعك جيدًا. اقترب من المايك." : "We couldn't hear you. Move closer to the mic."}</p>}
            {next && stars > 0 && <Link className="btn btn-primary mt-4" href={`/${next.kind}/${next.id}`}>{t("next")} →</Link>}
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-semibold text-muted">{t("measured")}</h2>
            <p className="mt-1 text-2xl font-bold text-jade">{value}</p>
            <p className="text-sm text-muted">{goal}</p>
            <Envelope env={m.envelope} thr={m.threshold} hl={hl as [number, number] | null} />
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-semibold text-muted">🧑‍🏫 {t("coach")} {coach?.ai && <span className="ms-1 rounded-full bg-jade-soft px-2 text-xs text-jade">AI · Nebius</span>}</h2>
            <p className="mt-1">{coach ? coach.text : t("analysing")}</p>
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-semibold text-muted">{t("words")}</h2>
            {!srOk ? <p className="text-sm text-muted">{t("noSR")}</p> : missed === null ? <p className="text-sm text-muted">…</p>
              : missed.length === 0 ? <p className="text-jade">✓ {t("allWords")}</p>
              : <p>{t("missed")}: <span className="quran text-xl text-rose">{missed.join("، ")}</span></p>}
          </div>
          <p className="text-center text-xs text-muted">{t("teacher")}</p>
        </div>
      )}
    </div>
  );
}

function highlight(text: string, focus: string) {
  const i = text.indexOf(focus);
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark className="rounded bg-gold-soft px-1 text-ink">{focus}</mark>{text.slice(i + focus.length)}</>;
}

function Envelope({ env, thr, hl }: { env: number[]; thr: number; hl: [number, number] | null }) {
  const max = Math.max(...env, thr * 2, 1e-3), w = 300, h = 70, bw = w / Math.max(env.length, 1);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 w-full" role="img" aria-label="Loudness over time">
      {hl && hl[1] > hl[0] && <rect x={hl[0] * bw} y={0} width={(hl[1] - hl[0]) * bw} height={h} fill="var(--color-gold-soft)" />}
      {env.map((v, i) => { const bh = Math.max(1, (v / max) * (h - 4)); return <rect key={i} x={i * bw} y={h - bh} width={Math.max(1, bw - 0.6)} height={bh} rx={0.8} fill={v > thr ? "var(--color-jade)" : "var(--color-line)"} />; })}
    </svg>
  );
}

function ruleFeedback(l: ReciteLevel, m: Metrics, s: number, lang: "en" | "ar") {
  const ar = lang === "ar";
  if (s === 0) return ar ? "لم نسمع صوتًا كافيًا. اقترب من المايك واقرأ بصوت واضح." : "We didn't hear enough. Move closer to the mic and recite clearly.";
  const tgt = (l.target ?? [2]).reduce((a, b) => (Math.abs(b - m.sustainCounts) < Math.abs(a - m.sustainCounts) ? b : a));
  if (l.rule === "madd") {
    const c = m.sustainCounts;
    if (s === 3) return ar ? `أحسنت! مددت ${c.toFixed(1)} حركات، قريب جدًا من ${tgt}.` : `Great job! You held it for ${c.toFixed(1)} counts, right on ${tgt}.`;
    return c < tgt ? (ar ? `مددت ${c.toFixed(1)} حركات فقط. أطل المد حتى ${tgt} حركات مع نبضات العدّ.` : `You held ${c.toFixed(1)} counts. Stretch it longer, to ${tgt}, following the pulse dots.`)
      : (ar ? `مددت ${c.toFixed(1)} حركات، أطول من اللازم. قصّر إلى ${tgt}.` : `You held ${c.toFixed(1)} counts, a bit too long. Aim for ${tgt}.`);
  }
  if (l.rule === "ghunnah") return m.nasalCounts < 1.5 ? (ar ? "الغنّة قصيرة. أبقِ الصوت في الأنف حركتين." : "The ghunnah was short. Keep the hum in your nose for 2 counts.") : (ar ? "غنّة جميلة! حافظ عليها حركتين." : "Nice ghunnah! Keep it at about 2 counts.");
  if (l.rule === "qalqalah") return m.qalqalah.detected ? (ar ? "قلقلة واضحة! الصوت ارتدّ عند الدال." : "Clear qalqalah! The dal bounced at the stop.") : (ar ? "لم نسمع الارتداد. أغلق على الدال ثم أطلقه بنبرة خفيفة." : "No bounce heard. Close on the dal, then release it with a small echo.");
  return m.pauses === l.expectedPauses ? (ar ? "وقفاتك في مكانها. ما شاء الله!" : "Your stops were in the right places. Ma sha Allah!") : m.pauses > (l.expectedPauses ?? 0) ? (ar ? "توقفت أكثر من اللازم. لا تقف في وسط الآية." : "You paused too often. Don't stop in the middle of an ayah.") : (ar ? "لم تقف عند نهاية كل آية. خذ نفسًا قصيرًا عند كل نهاية." : "You didn't stop at every ayah end. Take a short breath at each one.");
}
