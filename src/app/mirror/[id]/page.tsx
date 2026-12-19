"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { audioUrl, ayah, level, LEVELS, UNITS, type MirrorLevel, type Feature } from "@/data/lessons";
import { drawMouth, failing, features, loadFaceLandmarker, resetMouthBox, type Baseline, type Features } from "@/lib/face";
import { openMic } from "@/lib/audio";
import { useLang } from "@/lib/i18n";
import { alreadyGranted } from "@/lib/perm";
import { award } from "@/lib/progress";
import Mouth, { type MouthFrame } from "@/components/Mouth";
import PermissionGate, { type PermState } from "@/components/PermissionGate";
import Celebration from "@/components/Celebration";
import { Icon } from "@/components/Icons";

const LABEL: Record<Feature, { en: string; ar: string }> = {
  jawOpen: { en: "Jaw open", ar: "فتح الفك" }, pucker: { en: "Lip rounding", ar: "ضم الشفتين" }, spread: { en: "Lip spread", ar: "بسط الشفتين" },
  lipGap: { en: "Lip gap", ar: "انفراج الشفتين" }, rollLower: { en: "Lower lip in", ar: "الشفة السفلى للداخل" }, tuck: { en: "Lower lip under teeth", ar: "الشفة تحت الأسنان" },
};
type Phase = "gate" | "loading" | "calib" | "live" | "done";

// Ishmam in تَأْمَ۫نَّا (Yusuf 12:11), taught in three separate parts. Alafasy word timings from quran.com.
const CLIP = "https://verses.quran.com/Alafasy/mp3/012011.mp3";
const WORD: [number, number] = [5480, 7660], PHRASE: [number, number] = [4130, 7660];
type Part = { title: string; mode: string; voice: boolean; clip: [number, number]; clipLabel: string; todo: string[]; frames: MouthFrame[] };
const ishmamParts = (ar: boolean): Part[] => [
  { title: ar ? "المستوى ١: حركة الشفتين بصمت" : "Level 1: the lip movement, silent", mode: ar ? "بلا صوت" : "Silent", voice: false, clip: WORD, clipLabel: ar ? "استمع للكلمة" : "Hear the word",
    todo: ar ? ["قدّم شفتيك في دائرة صغيرة كأنك تطفئ شمعة.", "بلا أي صوت، ولا همس.", "ثبّت حتى يمتلئ الشريط. سأتعلّم منك مقدار ضمّك."] : ["Push your lips forward into a small circle, like blowing out a candle.", "No sound at all, not even a whisper.", "Hold until the bar fills. I'll learn how far YOUR lips round."],
    frames: [{ s: "rest", ms: 700 }, { s: "ishmam", ms: 1600, cap: ar ? "◯ بلا صوت" : "◯ no sound" }, { s: "rest", ms: 800 }] },
  { title: ar ? "المستوى ٢: الكلمة كاملة مع الإشمام" : "Level 2: the full word with ishmam", mode: ar ? "بصوت" : "Out loud", voice: true, clip: WORD, clipLabel: ar ? "استمع للعفاسي" : "Hear Alafasy",
    todo: ar ? ["اقرأ «تَأْمَ۫نَّا» كاملة بهدوء.", "بعد الميم مباشرة، مع بداية النون المشددة: ضمّ شفتيك لحظة.", "ثم أرخِهما وأكمل «نَّا» مع الغنّة."] : ["Recite the whole word «تَأْمَ۫نَّا» calmly.", "Right after the م, as the doubled ن starts: round your lips for a moment.", "Then release them and finish «nnaa» with its ghunnah."],
    frames: [{ s: "rest", ms: 600 }, { s: "open", ms: 360, cap: "تَـ", voice: true }, { s: "rest", ms: 230, cap: "أْ", voice: true }, { s: "close", ms: 300, cap: "مـ", voice: true }, { s: "ishmam", ms: 520, cap: ar ? "◯ إشمام" : "◯ ishmam", voice: true }, { s: "rest", ms: 520, cap: ar ? "نّ غنّة" : "nn… hum", voice: true }, { s: "open", ms: 620, cap: "ـنَا", voice: true }, { s: "rest", ms: 800 }] },
];
let clipAudio: HTMLAudioElement | null = null;
function playClip([a, b]: [number, number]) {
  clipAudio?.pause();
  const au = new Audio(CLIP); clipAudio = au;
  au.addEventListener("loadedmetadata", () => { au.currentTime = a / 1000; au.play().catch(() => {}); });
  au.addEventListener("timeupdate", () => { if (au.currentTime * 1000 >= b) au.pause(); });
}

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
  const [part, setPart] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [demoKey, setDemoKey] = useState(0);
  const parts = useMemo(() => ishmamParts(lang === "ar"), [lang]);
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
    resetMouthBox(); setHold(0); setPart(0); setWrong(null); setFlash(null); setResult(null);
    let alive = true, raf = 0, last = performance.now();
    const t0 = performance.now();
    // calibration
    const acc = { thick: 0, pucker: 0, spread: 0, width: 0, n: 0 }; let base: Baseline | null = null;
    let noise = 0, nN = 0, liveStart = 0;
    // scoring state
    let held = 0, tries = 1;
    // ishmam: three separate parts, each judged on its own
    let ip = 0, pauseUntil = 0, myRound = 0.32, ps = 0;
    type TL = { t: number; v: boolean; p: number; gap: number };
    const fresh = (t: number) => ({ voiced: 0, quietAfter: 0, roundQuiet: 0, roundLoud: 0, talk: 0, best: 0, jaw: 0, sum: 0, n: 0, t0: t, tl: [] as TL[] });
    let at = fresh(performance.now());
    setPhase("calib");
    const stop = () => { alive = false; cancelAnimationFrame(raf); cam.getTracks().forEach((x) => x.stop()); m?.close(); };
    streams.current = { stop };
    const finish = (secs: number) => {
      const stars = isIshmam ? (tries <= 1 ? 3 : tries <= 4 ? 2 : 1) : secs <= 6 ? 3 : secs <= 12 ? 2 : 1;
      award(l!.id, stars); setResult({ stars, secs, tries }); setPhase("done"); stop();
    };
    const loop = () => {
      if (!alive) return;
      const now = performance.now(), dt = now - last; last = now;
      const r = fl.detectForVideo(v, now);
      const lm = r.faceLandmarks?.[0];
      const shapes = r.faceBlendshapes?.[0]?.categories;
      let quiet = true, hiss = false, loudStrong = false;
      if (m) {
        const s = m.sample();
        if (!base) { noise += s.rms; nN++; }
        const thr = Math.max((noise / Math.max(nN, 1)) * 2.5, 0.012);
        quiet = s.rms < thr;
        loudStrong = s.rms > thr * 1.7; // clearly voiced, not breath or room noise
        hiss = !quiet && (s.zcr > 0.17 || s.centroid > 2600);
        setMic({ quiet, hiss });
      }
      if (!base) {
        if (lm && shapes) { const f = features(lm, shapes); acc.thick += f.thick; acc.pucker += f.pucker; acc.spread += f.spread; acc.width += f.width; acc.n++; }
        drawMouth(ctx, v, lm, false);
        setCalib(Math.min(1, (now - t0) / 1400));
        if (now - t0 > 1400 && acc.n > 10) { base = { thick: acc.thick / acc.n, pucker: acc.pucker / acc.n, spread: acc.spread / acc.n, width: acc.width / acc.n }; liveStart = now; setPhase("live"); }
        raf = requestAnimationFrame(loop); return;
      }
      if (lm && shapes) {
        const f = features(lm, shapes, base);
        setFeat(f);
        const bad = failing(f, l!.conds);
        const shapeOk = bad.length === 0;
        let ok = shapeOk;
        if (isIshmam) {
          const fail = (text: string, short: string) => { tries++; setWrong(text); setHint({ bad: true, text: short }); at = fresh(now); pauseUntil = now + 900; };
          const pass = () => {
            setWrong(null); setFlash(ar ? `أحسنت! المستوى ${ip + 1} ✓` : `Level ${ip + 1} done ✓`); setTimeout(() => setFlash(null), 1500);
            ip++; at = fresh(now); pauseUntil = now + 1600;
            if (ip >= 2) { finish((now - liveStart) / 1000); return true; }
            setPart(ip); setDemoKey((k) => k + 1); return false;
          };
          ps = ps ? ps * 0.6 + f.pucker * 0.4 : f.pucker; // smoothed rounding
          const need = l!.conds[0].min ?? 0.32;
          ok = false;
          if (now >= pauseUntil) {
            if (ip === 0) {
              // Level 1: lips round, completely silent. Learns this learner's own rounding.
              const rounded = ps >= need;
              if (rounded && !loudStrong) { at.roundQuiet += dt; at.sum += ps; at.n++; } else at.roundQuiet = Math.max(0, at.roundQuiet - dt * 0.6);
              if (rounded && loudStrong) at.roundLoud += dt;
              if (!rounded && loudStrong) at.talk += dt;
              at.best = Math.max(at.best, ps);
              if (f.jawOpen > 0.35) at.jaw += dt;
              ok = rounded && !loudStrong;
              setHint({ text: loudStrong ? (ar ? "صه! لا صوت هنا" : "Shh! No sound here") : rounded ? (ar ? "ثبّت… بصمت ✓" : "Hold it… silently ✓") : f.jawOpen > 0.35 ? (ar ? "أغلق فمك أكثر وقدّم الشفتين فقط" : "Close your mouth more, push only the lips forward") : (ar ? `ضمّ أكثر: ${Math.round((ps / need) * 100)}٪` : `Round more: ${Math.round((ps / need) * 100)}%`) });
              setHold(Math.min(1, at.roundQuiet / 800) / 2);
              if (at.roundQuiet >= 800) { myRound = Math.max(need, at.sum / Math.max(1, at.n)); if (pass()) return; }
              else if (at.roundLoud > 400) fail(ar ? "سمعنا صوتًا وشفتاك مضمومتان. هذا التمرين لحركة الشفتين فقط، بلا صوت." : "We heard your voice while your lips were rounded. This drill is the lip movement only, with no sound.", ar ? "بلا صوت" : "No sound");
              else if (at.talk > 800) fail(ar ? "تكلّمت. في هذا المستوى ضمّ شفتيك فقط بصمت." : "You spoke. In this level just round your lips, silently.", ar ? "بلا صوت!" : "No sound!");
              else if (now - at.t0 > 8000) {
                if (at.jaw > 2500) fail(ar ? "كان فمك مفتوحًا. أبقِ أسنانك شبه متلاصقة وقدّم الشفتين إلى الأمام فقط." : "Your mouth was open. Keep your teeth almost together and push only your lips forward.", ar ? "الفم مفتوح" : "Mouth open");
                else fail(ar ? `وصل ضمّك إلى ${Math.round((at.best / need) * 100)}٪ من المطلوب. قدّم شفتيك أكثر في دائرة صغيرة كأنك تقول «أو» بلا صوت.` : `Your rounding reached ${Math.round((at.best / need) * 100)}% of what's needed. Push your lips further forward into a small circle, like a silent "oo".`, ar ? "ضمّ أكثر" : "Round more");
              }
            } else {
              // Level 2: the whole word. Record the lips over the utterance, then judge WHERE the rounding happened.
              const speaking = !quiet;
              // open vowels (ta, naa) pull the mouth corners in too: only a near-closed jaw counts as ishmam rounding
              const pr = f.jawOpen > 0.3 ? ps * 0.4 : f.jawOpen > 0.2 ? ps * 0.75 : ps;
              if (speaking || at.voiced > 0) at.tl.push({ t: now, v: speaking, p: pr, gap: f.lipGap });
              if (speaking) { at.voiced += dt; at.quietAfter = 0; } else if (at.voiced > 0) at.quietAfter += dt;
              const thr = Math.max(0.15, myRound * 0.5);
              ok = speaking && pr >= thr;
              setHint({ text: at.voiced ? (pr >= thr ? (ar ? "◯ إشمام… ثم أرخِ" : "◯ ishmam… now release") : (ar ? "…" : "…")) : (ar ? "اقرأ «تَأْمَ۫نَّا» كاملة" : "Recite «تَأْمَ۫نَّا» in full") });
              setHold((1 + Math.min(0.9, at.voiced / 1400)) / 2);
              if (at.voiced > 0 && at.quietAfter >= 600) {
                const tl = at.tl, vs = tl.filter((x) => x.v);
                const T0 = vs[0]?.t ?? now, T1 = vs[vs.length - 1]?.t ?? now, dur = T1 - T0;
                const inWord = tl.filter((x) => x.t >= T0 && x.t <= T1);
                const rounds = inWord.filter((x) => x.p >= thr);
                const peak = inWord.reduce((m, x) => Math.max(m, x.p), 0);
                const closeT = inWord.find((x) => x.t > T0 + 80 && x.gap < 0.045)?.t;
                if (at.voiced < 250) { at = fresh(now); } // a cough or click: ignore
                else if (dur < 750) fail(ar ? "قصير جدًا. اقرأ الكلمة كاملة بهدوء، وغُنّ النون المشددة حركتين." : "Too short. Recite the whole word calmly, with the doubled ن hummed for 2 counts.", ar ? "قصير جدًا" : "Too short");
                else if (dur > 4500) fail(ar ? "اقرأ كلمة «تَأْمَ۫نَّا» وحدها ثم توقّف." : "Recite only the word «تَأْمَ۫نَّا», then stop.", ar ? "الكلمة فقط" : "Just the word");
                else if (!rounds.length) fail(ar ? `لم أرَ شفتيك تنضمّان أثناء الكلمة (وصلت ${Math.round((peak / thr) * 100)}٪ مما أحتاجه). ضمّهما لحظة بعد الميم مباشرة، كما فعلت في المستوى ١.` : `I didn't see your lips round during the word (they reached ${Math.round((peak / thr) * 100)}% of what I need). Round them for a moment right after the م, like in level 1.`, ar ? "لم أرَ الإشمام" : "No ishmam seen");
                else {
                  const rS = rounds[0].t, rE = rounds[rounds.length - 1].t;
                  const early = closeT ? rS < closeT - 80 : rS < T0 + dur * 0.25;
                  if (early) fail(ar ? "ضممت شفتيك مبكرًا، أثناء «تَأْ». الإشمام يأتي بعد الميم، عند بداية النون." : "You rounded too early, during «ta'». Ishmam comes after the م, as the ن begins.", ar ? "مبكر جدًا" : "Too early");
                  else if (rE > T1 - 120) fail(ar ? "بقيت شفتاك مضمومتين حتى آخر الكلمة. أرخِهما بعد الإشمام وانطق «نَّا» عادية." : "Your lips stayed rounded to the end of the word. Release them after the ishmam and say «nnaa» normally.", ar ? "أرخِ الشفتين" : "Release your lips");
                  else if (rE - rS > 1500) fail(ar ? "الضمّ كان طويلًا. الإشمام إشارة سريعة بالشفتين، لحظة ثم ترخيهما." : "The rounding was too long. Ishmam is a quick sign with the lips: a moment, then release.", ar ? "أقصر" : "Shorter");
                  else if (pass()) return;
                }
              }
            }
          }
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
  const P = parts[Math.min(part, 1)];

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
              <div className="glass mt-4 p-4">
                <div className="grid grid-cols-2 gap-2">
                  {parts.map((x, k) => (
                    <div key={k} className={`rounded-2xl p-2 text-center text-xs font-extrabold transition ${phase === "done" || k < part ? "bg-mint text-night" : k === part ? "bg-sun text-night" : "bg-white/10 text-lilac"}`}>
                      <div className="quran text-2xl leading-tight">{k === 0 ? "◯" : "تَأْمَ۫نَّا"}</div>{k < part ? "✓ " : ""}{x.mode}
                    </div>
                  ))}
                </div>
                <h2 className="mt-3 text-xl font-extrabold">{P.title}</h2>
                <div className="quran my-1 text-center text-5xl leading-[1.7]" dir="rtl">
                  {part === 0 ? <span className="font-sans text-4xl text-sun">◯ 🤫</span> : <span className="text-sun">تَأْمَ۫نَّا</span>}
                </div>
                <ol className="grid gap-1.5">{P.todo.map((t, i) => <li key={t} className="flex gap-2 text-sm font-bold"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/15 text-xs">{i + 1}</span>{t}</li>)}</ol>
                {flash && <div className="pop mt-3 rounded-2xl bg-mint p-3 text-center font-extrabold text-night">{flash}</div>}
                {wrong && !flash && (
                  <div className="pop mt-3 rounded-2xl border-2 border-pink bg-pink/15 p-3">
                    <div className="flex items-center gap-2 font-extrabold text-pink"><Icon name="x" className="h-5 w-5" />{ar ? "ما الخطأ؟" : "What went wrong"}</div>
                    <p className="mt-1 text-sm font-bold">{wrong}</p>
                    <p className="mt-1 text-xs text-lilac">{ar ? `أعد المستوى ${part + 1} فقط.` : `Just try level ${part + 1} again.`}</p>
                  </div>
                )}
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
            {isIshmam ? (
              <>
                <div className="glass p-4 text-center">
                  <h2 className="text-sm font-extrabold text-lilac">{ar ? `شاهد ثم قلّد: المستوى ${part + 1}` : `Watch, then copy: level ${part + 1}`}</h2>
                  <Mouth key={`${part}-${demoKey}`} shape="ishmam" frames={P.frames} className="w-56" />
                  <button onClick={() => { playClip(P.clip); setDemoKey((k) => k + 1); }} className="btn btn-glass mt-3 text-sm"><Icon name="play" className="h-4 w-4" />{P.clipLabel}</button>
                </div>
                <div className="glass p-4 text-center">
                  <div className="text-xs font-bold text-lilac">{ar ? "سورة يوسف ١٢:١١ (جزء من الآية)" : "Surah Yusuf 12:11 (part of the ayah)"}</div>
                  <p className="quran mt-1 text-3xl leading-[1.9]" dir="rtl"><span className="text-white/60">مَا لَكَ لَا </span><span className="rounded-xl bg-sun/20 px-2 text-sun">تَأْمَ۫نَّا</span></p>
                  <div className="mt-2 flex justify-center gap-2">
                    <button onClick={() => playClip(WORD)} className="btn btn-sun text-sm"><Icon name="play" className="h-4 w-4" />{ar ? "الكلمة" : "The word"}</button>
                    <button onClick={() => playClip(PHRASE)} className="btn btn-glass text-sm"><Icon name="play" className="h-4 w-4" />{ar ? "مع ما قبلها" : "In context"}</button>
                  </div>
                  <p className="mt-3 text-start text-sm text-lilac">{ar ? "أصلها «تَأْمَنُنَا» بنونين، أُدغمت الأولى في الثانية. الإشمام: ضمّ الشفتين بلا صوت إشارةً إلى ضمة النون الأولى المحذوفة. القارئ: مشاري العفاسي." : "The word was originally «ta'manunā» with two nuns, merged into one doubled nun. Ishmam means rounding the lips with no sound, as a sign of the first nun's lost damma. Reciter: Mishary Alafasy."}</p>
                </div>
              </>
            ) : (
            <div className="glass p-4 text-center">
              <h2 className="text-sm font-extrabold text-lilac">{ar ? "الشكل المطلوب" : "Target shape"}</h2>
              <div className="grid place-items-center"><Mouth shape={l.shape} className="w-60" /></div>
              <p className="mt-1 text-sm">{l.how[lang]}</p>
              {l.ayah && <div className="mt-3 rounded-2xl bg-white/10 p-3"><p className="quran text-2xl">{ayah(l.ayah)}</p><audio controls src={audioUrl(l.ayah)} className="mt-2 w-full" preload="none" /></div>}
            </div>
            )}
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
