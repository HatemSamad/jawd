"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { audioUrl, ayah, level, LEVELS, UNITS, type MirrorLevel, type Feature } from "@/data/lessons";
import { drawMouth, failing, features, loadFaceLandmarker, resetMouthBox, type Baseline, type Features } from "@/lib/face";
import { openMic } from "@/lib/audio";
import { useLang } from "@/lib/i18n";
import { alreadyGranted } from "@/lib/perm";
import { award } from "@/lib/progress";
import Mouth from "@/components/Mouth";
import PermissionGate, { type PermState } from "@/components/PermissionGate";
import Celebration from "@/components/Celebration";
import { Icon } from "@/components/Icons";

const LABEL: Record<Feature, { en: string; ar: string }> = {
  jawOpen: { en: "Jaw open", ar: "فتح الفك" }, pucker: { en: "Lip rounding", ar: "ضم الشفتين" }, spread: { en: "Lip spread", ar: "بسط الشفتين" },
  lipGap: { en: "Lip gap", ar: "انفراج الشفتين" }, rollLower: { en: "Lower lip in", ar: "الشفة السفلى للداخل" }, tuck: { en: "Lower lip under teeth", ar: "الشفة تحت الأسنان" },
};
type Phase = "gate" | "loading" | "calib" | "live" | "done";

export default function MirrorPage() {
  const { id } = useParams<{ id: string }>();
  const l = level(id) as MirrorLevel | undefined;
  const { lang } = useLang();
  const ar = lang === "ar";
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>("gate");
  const [perm, setPerm] = useState<PermState>("ask");
  const [feat, setFeat] = useState<Features | null>(null);
  const [hint, setHint] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const [hold, setHold] = useState(0);
  const [mic, setMic] = useState<{ quiet: boolean; hiss: boolean } | null>(null);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<{ stars: number; secs: number; tries: number } | null>(null);
  const [calib, setCalib] = useState(0);
  const streams = useRef<{ stop: () => void } | null>(null);

  useEffect(() => () => streams.current?.stop(), []);
  useEffect(() => {
    if (!l || l.kind !== "mirror") return;
    alreadyGranted(l.silent || l.hiss ? ["camera", "microphone"] : ["camera"]).then((g) => { if (g) allow(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!l || l.kind !== "mirror") return <p className="pt-10">Not found</p>;
  const u = UNITS.find((x) => x.id === l.unit)!;
  const next = LEVELS[LEVELS.findIndex((x) => x.id === l.id) + 1];
  const needMic = !!(l.silent || l.hiss);
  const isIshmam = l.shape === "ishmam";

  async function allow() {
    setPerm("waiting");
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 960, height: 720 } });
      const m = needMic ? await openMic() : null;
      setPhase("loading");
      run(cam, m);
    } catch (e) { console.error(e); setPerm("denied"); }
  }

  async function run(cam: MediaStream, m: Awaited<ReturnType<typeof openMic>> | null) {
    const fl = await loadFaceLandmarker();
    while (!video.current || !canvas.current) await new Promise((r) => setTimeout(r, 30));
    const v = video.current!; v.srcObject = cam; await v.play();
    const c = canvas.current!; c.width = 640; c.height = 480;
    const ctx = c.getContext("2d")!;
    resetMouthBox(); setHold(0); setStep(0); setResult(null);
    let alive = true, raf = 0, last = performance.now();
    const t0 = performance.now();
    // calibration
    const acc = { thick: 0, pucker: 0, spread: 0, n: 0 }; let base: Baseline | null = null;
    let noise = 0, nN = 0, liveStart = 0;
    // scoring state
    let held = 0, tries = 1;
    // ishmam sequence state
    let st = 0, voicedMs = 0, quietMs = 0, roundQuiet = 0, roundLoud = 0, since = 0;
    setPhase("calib");
    const stop = () => { alive = false; cancelAnimationFrame(raf); cam.getTracks().forEach((x) => x.stop()); m?.close(); };
    streams.current = { stop };
    const finish = (secs: number) => {
      const stars = isIshmam ? (tries <= 1 ? 3 : tries <= 3 ? 2 : 1) : secs <= 6 ? 3 : secs <= 12 ? 2 : 1;
      award(l!.id, stars); setResult({ stars, secs, tries }); setPhase("done"); stop();
    };
    const loop = () => {
      if (!alive) return;
      const now = performance.now(), dt = now - last; last = now;
      const r = fl.detectForVideo(v, now);
      const lm = r.faceLandmarks?.[0];
      const shapes = r.faceBlendshapes?.[0]?.categories;
      let quiet = true, hiss = false;
      if (m) {
        const s = m.sample();
        if (!base) { noise += s.rms; nN++; }
        const thr = Math.max((noise / Math.max(nN, 1)) * 2.5, 0.012);
        quiet = s.rms < thr;
        hiss = !quiet && (s.zcr > 0.17 || s.centroid > 2600);
        setMic({ quiet, hiss });
      }
      if (!base) {
        if (lm && shapes) { const f = features(lm, shapes); acc.thick += f.thick; acc.pucker += f.pucker; acc.spread += f.spread; acc.n++; }
        drawMouth(ctx, v, lm, false);
        setCalib(Math.min(1, (now - t0) / 1400));
        if (now - t0 > 1400 && acc.n > 10) { base = { thick: acc.thick / acc.n, pucker: acc.pucker / acc.n, spread: acc.spread / acc.n }; liveStart = now; setPhase("live"); }
        raf = requestAnimationFrame(loop); return;
      }
      if (lm && shapes) {
        const f = features(lm, shapes, base);
        setFeat(f);
        const bad = failing(f, l!.conds);
        const shapeOk = bad.length === 0;
        let ok = shapeOk;
        if (isIshmam) {
          // 1) voice "ta'ma"  2) silent rounding  3) voice "nnaa"
          if (!quiet) { voicedMs += dt; quietMs = 0; } else { quietMs += dt; }
          if (st === 0) {
            setHint({ text: ar ? "١) قل «تَأْمَـ» بصوت واضح" : "1) Say \"ta'ma…\" out loud" });
            if (voicedMs > 250 && quiet) { st = 1; since = now; roundQuiet = 0; roundLoud = 0; setStep(1); }
          } else if (st === 1) {
            if (shapeOk && quiet) roundQuiet += dt; else roundQuiet = Math.max(0, roundQuiet - dt);
            if (shapeOk && !quiet) roundLoud += dt;
            setHint({ text: ar ? "٢) الآن ضمّ شفتيك بصمت!" : "2) Now round your lips silently!" });
            if (roundLoud > 300) { tries++; st = 0; voicedMs = 0; setStep(0); setHint({ bad: true, text: ar ? "سمعنا صوتًا أثناء الضم. هذا رَوْم أو ضمة، والإشمام بلا صوت. حاول مجددًا." : "We heard sound while you rounded. That's like a damma (rawm). Ishmam is silent. Try again." }); }
            else if (roundQuiet >= l!.holdMs) { st = 2; since = now; voicedMs = 0; setStep(2); }
            else if (now - since > 3000) { tries++; st = 0; voicedMs = 0; setStep(0); setHint({ bad: true, text: ar ? "نسيت ضمّ الشفتين بعد «تَأْمَـ». حاول مجددًا." : "You forgot the silent lip rounding after \"ta'ma\". Try again." }); }
          } else if (st === 2) {
            setHint({ text: ar ? "٣) أكمل «نَّا»" : "3) Finish with \"nnaa\"" });
            if (voicedMs > 200) { finish((now - liveStart) / 1000); return; }
            if (now - since > 2500) { tries++; st = 0; voicedMs = 0; setStep(0); setHint({ bad: true, text: ar ? "أكمل الكلمة بـ«نَّا» بعد الإشمام." : "Finish the word with \"nnaa\" after the rounding." }); }
          }
          ok = st === 1 ? shapeOk && quiet : st === 2;
          setHold(st / 3 + (st === 1 ? Math.min(1, roundQuiet / l!.holdMs) / 3 : 0));
        } else {
          if (l!.hiss) ok = shapeOk && hiss;
          held = ok ? held + dt : Math.max(0, held - dt * 0.5);
          setHold(Math.min(1, held / l!.holdMs));
          setHint(!shapeOk ? { text: bad[0].hint[lang] } : l!.hiss && !hiss ? { text: ar ? "شفتك صحيحة! الآن انفخ الهواء: «ففففف»" : "Lip is right! Now blow air: \"fffff\"" } : { text: ar ? "رائع! ثبّت…" : "Great! Hold it…" });
          if (held >= l!.holdMs) { finish((now - liveStart) / 1000); return; }
        }
        drawMouth(ctx, v, lm, ok);
      } else { drawMouth(ctx, v, undefined, false); setHint({ text: ar ? "اجعل وجهك أمام الكاميرا" : "Bring your face in front of the camera" }); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  const restart = () => { setPhase("gate"); setPerm("ask"); setFeat(null); };
  const steps = [ar ? "تَأْمَـ" : "ta'ma", ar ? "ضمّ بصمت" : "silent round", ar ? "نَّا" : "nnaa"];

  return (
    <div className="pt-5">
      <div className="flex items-center gap-3">
        <Link href="/" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Back"><Icon name="x" className="h-5 w-5" /></Link>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-mint shadow-[inset_0_-4px_0_rgba(0,0,0,.15)] transition-[width] duration-150" style={{ width: `${hold * 100}%` }} /></div>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="grid h-16 w-16 place-items-center rounded-2xl text-4xl text-white shadow-[0_5px_0_rgba(0,0,0,.25)]" style={{ background: `linear-gradient(160deg, ${u.color}, ${u.lip})` }}><span className="quran leading-none">{l.icon}</span></div>
        <div><h1 className="text-2xl font-extrabold sm:text-3xl">{l.title[lang]}</h1><p className="quran text-2xl text-sun">{l.letter}</p></div>
      </div>

      {phase === "gate" ? (
        <div className="glass mt-5"><PermissionGate kind={needMic ? "both" : "camera"} state={perm} onAllow={allow} /></div>
      ) : (
        <div className="mt-5 grid gap-5 md:grid-cols-[1.25fr_1fr]">
          <div>
            <div className="relative overflow-hidden rounded-[2rem] border-4 bg-night shadow-[0_8px_0_#0b022a]" style={{ aspectRatio: "4 / 3", borderColor: hint.bad ? "#ff4fa0" : hold > 0.05 ? "#3ee0a1" : "#ffc83d" }}>
              <video ref={video} playsInline muted className="hidden" />
              <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
              {phase === "loading" && <div className="absolute inset-0 grid place-items-center text-lg font-bold"><span className="bob">{ar ? "جارٍ تجهيز المرآة…" : "Getting the mirror ready…"}</span></div>}
              {phase === "calib" && (
                <div className="absolute inset-x-4 top-4 rounded-2xl bg-night/80 p-3 text-center font-bold">
                  {ar ? "أرخِ فمك لثانية…" : "Relax your mouth for a second…"}
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full bg-sun" style={{ width: `${calib * 100}%` }} /></div>
                </div>
              )}
              {phase === "live" && hint.text && (
                <div className={`absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl p-2.5 font-bold shadow-[0_4px_0_rgba(0,0,0,.25)] ${hint.bad ? "bg-pink text-white" : "bg-white text-night"}`}>
                  <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" />{hint.text}
                </div>
              )}
            </div>
            {isIshmam ? (
              <div className="glass mt-4 p-4 text-center">
                <div className="text-sm font-extrabold text-lilac">{ar ? "قلها مرة واحدة متصلة:" : "Say it in one smooth go:"}</div>
                <div className="quran mt-1 flex items-center justify-center gap-1 text-5xl leading-[1.8]" dir="rtl">
                  {["تَأْمَـ", "", "ـنَّا"].map((t, k) => (
                    <span key={k} className={`rounded-2xl px-3 transition ${step > k ? "bg-mint/30 text-mint" : step === k ? "bg-sun text-night bob" : "text-white/50"}`}>
                      {k === 1 ? <span className="font-sans text-2xl font-extrabold">{steps[1]} ◯</span> : t}
                    </span>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-bold text-lilac">
                  <span>{ar ? "١. بصوت" : "1. Out loud"}</span><span>{ar ? "٢. شفتان مضمومتان بلا صوت" : "2. Lips round, NO sound"}</span><span>{ar ? "٣. بصوت" : "3. Out loud"}</span>
                </div>
              </div>
            ) : (
              <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(ar ? ["ضع وجهك أمام الكاميرا", "أرخِ فمك ثانية", "قلّد الفم المتحرك", "ثبّت حتى يمتلئ الشريط الأخضر"] : ["Face the camera", "Relax for a second", "Copy the moving mouth", "Hold until the green bar fills"]).map((t, i) => {
                  const on = phase === "calib" ? i === 1 : phase === "live" ? (hold > 0.05 ? i === 3 : i === 2) : i === 0;
                  return <li key={t} className={`flex items-center gap-2 rounded-2xl p-2.5 text-sm font-bold transition ${on ? "bg-sun text-night" : "bg-white/10 text-lilac"}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${on ? "bg-night text-sun" : "bg-white/15"}`}>{i + 1}</span>{t}</li>;
                })}
              </ol>
            )}
          </div>
          <div className="grid content-start gap-4">
            <div className="glass p-4 text-center">
              <h2 className="text-sm font-extrabold text-lilac">{ar ? "الشكل المطلوب" : "Target shape"}</h2>
              <div className="grid place-items-center"><Mouth shape={l.shape} className="w-60" /></div>
              <p className="mt-1 text-sm">{l.how[lang]}</p>
              {l.ayah && <div className="mt-3 rounded-2xl bg-white/10 p-3"><p className="quran text-2xl">{ayah(l.ayah)}</p><audio controls src={audioUrl(l.ayah)} className="mt-2 w-full" preload="none" /></div>}
            </div>
            {feat && phase === "live" && (
              <div className="glass grid gap-3 p-4">
                {l.conds.map((c) => {
                  const v = feat[c.f], max = c.f === "lipGap" ? 0.3 : 1;
                  const ok = !((c.min !== undefined && v < c.min) || (c.max !== undefined && v > c.max));
                  return (
                    <div key={c.f}>
                      <div className="flex justify-between text-sm font-bold"><span>{LABEL[c.f][lang]}</span><span className={ok ? "text-mint" : "text-sun"}>{ok ? "✓" : "…"}</span></div>
                      <div className="relative mt-1 h-3 rounded-full bg-white/15">
                        <div className={`h-3 rounded-full transition-[width] duration-100 ${ok ? "bg-mint" : "bg-sun"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />
                        {c.min !== undefined && <span className="absolute -top-1 h-5 w-1 rounded bg-white" style={{ insetInlineStart: `${(c.min / max) * 100}%` }} />}
                        {c.max !== undefined && <span className="absolute -top-1 h-5 w-1 rounded bg-pink" style={{ insetInlineStart: `${(c.max / max) * 100}%` }} />}
                      </div>
                    </div>
                  );
                })}
                {mic && (
                  <div className="flex flex-wrap gap-2 text-sm font-bold">
                    <span className={`flex items-center gap-1 rounded-full px-3 py-1 ${mic.quiet ? "bg-white/15" : "bg-sun text-night"}`}><Icon name="mic" className="h-4 w-4" />{mic.quiet ? (ar ? "صامت" : "Silent") : (ar ? "صوت" : "Sound")}</span>
                    {l.hiss && <span className={`rounded-full px-3 py-1 ${mic.hiss ? "bg-mint text-night" : "bg-white/15"}`}>{ar ? "همس «ف»" : "\"f\" hiss"} {mic.hiss ? "✓" : ""}</span>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {phase === "done" && result && (
        <Celebration stars={result.stars} onRetry={restart} nextHref={next ? `/${next.kind}/${next.id}` : undefined}
          rows={[{ label: "XP", value: `+${result.stars * 10 + 5}` }, { label: ar ? "المدة" : "Time", value: `${result.secs.toFixed(1)}s` }, ...(isIshmam ? [{ label: ar ? "المحاولات" : "Tries", value: String(result.tries) }] : [])]} />
      )}
    </div>
  );
}
