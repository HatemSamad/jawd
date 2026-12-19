"use client";
// Live Al-Fatiha teacher: follows the reciter word by word (Follower ported from the Tajweed project + Chrome live
// speech recognition), measures madd lengths live from the microphone, and corrects each ayah the moment it ends.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AYAT, LEGEND, SPECIAL, type Word } from "@/data/fatiha";
import { audioUrl } from "@/data/lessons";
import { analyse, openMic, FRAME_MS, type Frame, type Metrics } from "@/lib/audio";
import { Follower } from "@/lib/recitation-follow";
import { alignAyah, heardWords, keysFor, verdicts, type Verdict } from "@/lib/fatiha-judge";
import { useLang } from "@/lib/i18n";
import { alreadyGranted } from "@/lib/perm";
import { award } from "@/lib/progress";
import PermissionGate, { type PermState } from "@/components/PermissionGate";
import Celebration from "@/components/Celebration";
import CompareAyah, { type UserTake } from "@/components/CompareAyah";
import { drawMouth, features, loadFaceLandmarker, resetMouthBox } from "@/lib/face";
import { Icon } from "@/components/Icons";

const UNIT = 0.42; // seconds per harakah (count) at a calm murattal pace
type WState = "pending" | "ok" | "skipped" | "unclear";
type Check = { ok: boolean; warn?: boolean; tip?: boolean; label: string; detail: string };
type Result = { a: number; checks: Check[]; score: number; arid: number; m: Metrics };
type Toast = { id: number; ok: boolean; text: string };

// Flat word list (without ayah-number markers) with ayah index and madd expectations
const WORDS: (Word & { a: number; last: boolean; madd: number[] | null })[] = AYAT.flatMap((ws, a) => {
  const real = ws.filter((w) => !w.end);
  return real.map((w, i) => {
    const cls = w.segs.map((s) => s.c).join(" ");
    const last = i === real.length - 1;
    const madd = cls.includes("tj-madd-nec") ? [6] : cls.includes("tj-madd-conn") ? [4, 5] : cls.includes("tj-madd-sep") && last ? [2, 4, 6] : cls.includes("tj-madd-normal") ? [2] : null;
    return { ...w, a, last, madd };
  });
});
const STARTS = AYAT.map((_, a) => WORDS.findIndex((w) => w.a === a));
const syllables = (s: string) => Math.max(1, (s.match(/[\u064B-\u0650]/g) ?? []).length);
const EXP = AYAT.map((ws) => keysFor(ws.filter((w) => !w.end).map((w) => w.plain)));
const IDX = AYAT.map((_, a) => WORDS.map((w, i) => (w.a === a ? i : -1)).filter((i) => i >= 0));

export default function Fatiha() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const [perm, setPerm] = useState<PermState>("ask");
  const [ready, setReady] = useState(false);
  useEffect(() => { alreadyGranted(["microphone"]).then((g) => g && setReady(true)); }, []);
  const [srOk, setSrOk] = useState(true);
  const [live, setLive] = useState(false);
  const [states, setStates] = useState<WState[]>(() => WORDS.map(() => "pending"));
  const [pos, setPos] = useState(-1);
  const [level, setLevel] = useState<number[]>([]);
  const [hold, setHold] = useState(0);
  const [holdTarget, setHoldTarget] = useState<number[] | null>(null);
  const [results, setResults] = useState<Record<number, Result>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [coach, setCoach] = useState<{ text: string; ai: boolean } | null>(null);
  const [celebrate, setCelebrate] = useState<{ stars: number; score: number } | null>(null);
  const [takes, setTakes] = useState<Record<number, UserTake>>({});
  const [camOn, setCamOn] = useState(false);
  const [lips, setLips] = useState<Record<number, boolean>>({});
  const camRef = useRef<HTMLCanvasElement>(null);
  const vidRef = useRef<HTMLVideoElement>(null);
  const lipsRef = useRef<Record<number, boolean>>({});
  const eng = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => eng.current?.stop(), []);

  const toast = (ok: boolean, text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [{ id, ok, text }, ...t].slice(0, 3));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  };

  async function allow() {
    setPerm("waiting");
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); setReady(true); }
    catch { setPerm("denied"); }
  }

  function evaluate(a: number, frames: Frame[], noise: number, sim: number[], alts: Set<string>, secPerSyl: number, joined: boolean): Result & { v: Verdict[] } {
    const m = analyse(frames, noise, UNIT);
    const idx = IDX[a];
    const syl = idx.map((i) => syllables(WORDS[i].plain)), total = syl.reduce((x, y) => x + y, 0);
    const v = verdicts(EXP[a], sim, alts, m.voicedSec, total * secPerSyl, (run) => run.reduce((x, k) => x + syl[k], 0) / total);
    const skipped = idx.filter((_, k) => v[k] === "skipped"), unclear = idx.filter((_, k) => v[k] === "unclear");
    const names = (l: number[]) => l.map((i) => WORDS[i].plain).join(ar ? "، " : " · ");
    const checks: Check[] = [];
    checks.push(skipped.length ? { ok: false, label: ar ? "الكلمات" : "Words", detail: ar ? `تركتَ: ${names(skipped)}${unclear.length ? `، ولم تتضح: ${names(unclear)}` : ""}` : `You left out: ${names(skipped)}${unclear.length ? `. Not clear: ${names(unclear)}` : ""}` }
      : unclear.length ? { ok: false, warn: true, label: ar ? "الكلمات" : "Words", detail: ar ? `لم أسمع بوضوح: ${names(unclear)}. أعطِ كل حرف حقه.` : `I couldn't hear clearly: ${names(unclear)}. Pronounce every letter fully.` }
      : { ok: true, label: ar ? "الكلمات" : "Words", detail: ar ? "كل الكلمات صحيحة وواضحة" : "Every word clear and in order" });
    const c = m.endCounts, near = [2, 4, 6].reduce((x, y) => (Math.abs(y - c) < Math.abs(x - c) ? y : x));
    const endOk = c >= 1.4 && Math.abs(c - near) <= 0.8;
    checks.push({ ok: endOk, label: ar ? "المدّ العارض عند الوقف" : "Madd at the stop", detail: c < 1.4 ? (ar ? `قصير (${c.toFixed(1)}). امدد قبل الوقف ٢ أو ٤ أو ٦ حركات.` : `Too short (${c.toFixed(1)} counts). Hold it 2, 4 or 6 before stopping.`) : endOk ? `${c.toFixed(1)} ≈ ${near} ✓` : (ar ? `${c.toFixed(1)}: بين الأطوال. اختر ٢ أو ٤ أو ٦.` : `${c.toFixed(1)} counts, in between. Choose 2, 4 or 6.`) });
    const sp = SPECIAL[a];
    if (sp?.kind === "lazim") { const v = m.innerCounts; checks.push({ ok: v >= 5, label: ar ? "المدّ اللازم ٦" : "Necessary madd (6)", detail: v >= 5 ? `${v.toFixed(1)} ✓` : (ar ? `${v.toFixed(1)} فقط في ٱلضَّآلِّينَ. يجب ست حركات.` : `Only ${v.toFixed(1)} counts in ٱلضَّآلِّينَ. It must be 6.`) }); }
    if (sp?.kind === "tabii") { const v = m.firstCounts; const ok = v >= 1.3 && v <= 3.2; checks.push({ ok, warn: !ok, label: ar ? "المدّ الطبيعي ٢" : "Natural madd (2)", detail: ok ? `≈ ${v.toFixed(1)} ✓` : v > 3.2 ? (ar ? `≈ ${v.toFixed(1)}: أطول من اللازم في مَٰلِكِ.` : `≈ ${v.toFixed(1)}: too long in مَٰلِكِ (2 counts).`) : (ar ? "قصير في مَٰلِكِ." : "Too short in مَٰلِكِ.") }); }
    const lipW = idx.filter((i) => i in lipsRef.current);
    if (lipW.length) { const good = lipW.filter((i) => lipsRef.current[i]).length; checks.push({ ok: good === lipW.length, warn: good < lipW.length, label: ar ? "الشفتان في م/ب" : "Lips on م / ب", detail: good === lipW.length ? (ar ? `أطبقت الشفتين في كل الكلمات (${good}/${lipW.length}) ✓` : `Lips closed fully in every word (${good}/${lipW.length}) ✓`) : (ar ? `لم تُطبق الشفتين في: ${lipW.filter((i) => !lipsRef.current[i]).map((i) => WORDS[i].plain).join("، ")}` : `Lips didn't fully close in: ${lipW.filter((i) => !lipsRef.current[i]).map((i) => WORDS[i].plain).join(" · ")}`) }); }
    const minDur = syllables(idx.map((i) => WORDS[i].plain).join(" ")) * 0.16;
    if (m.durSec < minDur) checks.push({ ok: false, warn: true, label: ar ? "السرعة" : "Pace", detail: ar ? "سريع جدًا، تمهّل وأعطِ كل حرف حقه." : "Too fast. Slow down and give each letter its due." });
    if (m.longestPauseMs > 900 && a !== 6) checks.push({ ok: false, warn: true, label: ar ? "وقفة في الوسط" : "Pause mid-ayah", detail: ar ? "حاول قراءة الآية بنفَس واحد." : "Try the ayah in one breath." });
    if (joined) checks.push({ ok: false, warn: true, tip: true, label: ar ? "الوقف على رأس الآية" : "Stop at the ayah end", detail: ar ? "وصلتَ هذه الآية بما بعدها. السنّة الوقوف على رأس كل آية." : "You joined this ayah to the next. The Sunnah is to stop at the end of every ayah." });
    const wordScore = (v.filter((x) => x === "ok").length + 0.5 * unclear.length) / idx.length;
    const other = checks.slice(1).filter((x) => !x.tip);
    const score = Math.round(100 * (0.55 * wordScore + 0.45 * (other.filter((x) => x.ok).length / Math.max(other.length, 1))));
    return { a, checks, score, arid: endOk ? near : 0, m, v };
  }

  async function start() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) { setSrOk(false); return; }
    setStates(WORDS.map(() => "pending")); setPos(-1); setResults({}); setCoach(null); setCelebrate(null); setToasts([]);
    setTakes({}); setLips({}); lipsRef.current = {};
    const mic = await openMic();
    // record the take so it can be compared with Sheikh Mishary Alafasy afterwards
    const chunks: Blob[] = [];
    let recorder: MediaRecorder | null = null;
    try { recorder = new MediaRecorder(mic.stream); recorder.ondataavailable = (e) => chunks.push(e.data); recorder.start(); } catch {}
    const tRec0 = performance.now();
    const wordT: number[] = WORDS.map(() => NaN);
    const range: [number, number][] = AYAT.map(() => [Infinity, 0]);
    let segStart = 0;
    // optional camera: watch the lips close on م / ب while reciting
    const closed: number[] = [], seen: number[] = [];
    let camStop = () => {};
    if (camOn) {
      try {
        const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } });
        const fl = await loadFaceLandmarker();
        const v = vidRef.current!, c = camRef.current!; v.srcObject = cam; await v.play(); c.width = 320; c.height = 240; resetMouthBox();
        const ctx = c.getContext("2d")!; let on = true, raf = 0;
        const loop = () => { if (!on) return; const now = performance.now(); const r = fl.detectForVideo(v, now); const lm = r.faceLandmarks?.[0]; const sh = r.faceBlendshapes?.[0]?.categories;
          let ok = false; if (lm && sh) { const f = features(lm, sh); seen.push(now); if (f.lipGap < 0.04 && f.jawOpen < 0.2) { closed.push(now); ok = true; } }
          drawMouth(ctx, v, lm, ok); raf = requestAnimationFrame(loop); };
        raf = requestAnimationFrame(loop);
        camStop = () => { on = false; cancelAnimationFrame(raf); cam.getTracks().forEach((t) => t.stop()); };
      } catch { setCamOn(false); }
    }
    const follower = new Follower(WORDS.map((w) => w.plain), { rewind: true, hint: 0, ayahStarts: STARTS });
    let st: WState[] = WORDS.map(() => "pending"), p = -1, shown = -1, active = true, lastMove = performance.now();
    // everything the recogniser heard (one entry per result, interim ones overwritten), for the ayah judge
    const heardRes: string[] = []; const alts = new Set<string>(); let resBase = 0, cursor = 0;
    const pace: number[] = []; let secPerSyl = 0.2;
    let voicedSince = 0, lostWarned = false, lastPauseT = performance.now(), pending: { a: number; at: number } | null = null;
    const joinedAyah = new Set<number>();
    const wordMs = (i: number) => syllables(WORDS[i].plain) * secPerSyl * 1000 + (WORDS[i].madd && !WORDS[i].last ? (Math.min(...WORDS[i].madd!) - 1) * UNIT * 1000 : 0);
    const ayahFrames: Frame[][] = AYAT.map(() => []);
    const done: Record<number, Result> = {};
    let noise = 0, nN = 0, seg: Frame[] = [], quiet = 0, voicedRun = 0, holdMs = 0, miss = 0, ema = 0;
    const t0 = performance.now();

    const commit = (a: number) => {
      pending = null;
      if (done[a] || !ayahFrames[a].length) return;
      const heard = heardRes.flatMap((t) => heardWords(t ?? ""));
      const { sim, end } = alignAyah(EXP[a], heard, Math.max(0, cursor - 1));
      if (sim.some((x) => x > 0)) cursor = Math.max(cursor, end);
      const r = evaluate(a, ayahFrames[a], noise / Math.max(nN, 1), sim, alts, secPerSyl, joinedAyah.has(a));
      // learn the reciter's own pace from cleanly recited ayat
      if (r.v.every((x) => x === "ok") && r.m.voicedSec > 0.5) { pace.push(r.m.voicedSec / IDX[a].reduce((x, i) => x + syllables(WORDS[i].plain), 0)); const srt = [...pace].sort((x, y) => x - y); secPerSyl = Math.min(0.35, Math.max(0.12, srt[Math.floor(srt.length / 2)])); }
      st = [...st]; IDX[a].forEach((i, k) => (st[i] = r.v[k])); setStates(st);
      done[a] = r; setResults({ ...done });
      const bad = r.checks.find((c) => !c.ok);
      toast(!bad, bad ? `${ar ? "الآية" : "Ayah"} ${a + 1}: ${bad.detail}` : `${ar ? "الآية" : "Ayah"} ${a + 1}: ${ar ? "ممتاز! ما شاء الله" : "excellent, ma sha Allah!"}`);
      if (a === 6 || Object.keys(done).length === 7) finish();
    };
    const move = (np: number) => {
      if (np < 0 || np === p) return;
      // Words the tracker jumped over are NOT called skipped here: the recogniser often drops
      // words. Each ayah is judged as a whole when it ends (see commit).
      if (np < p) { st = st.map((x, i) => (i > np && !done[WORDS[i].a] ? "pending" : x)); setStates(st); }
      const prevAyah = p >= 0 ? WORDS[p].a : -1;
      const nowT = performance.now();
      if (np > p) {
        wordT[np] = (nowT - tRec0) / 1000 - 0.6;
        const prevT = lastMove;
        if (camOn && /[مب]/.test(WORDS[np].plain)) {
          const w = np;
          setTimeout(() => {
            const lo = prevT - 900, hi = nowT + 400;
            if (seen.filter((t) => t >= lo && t <= hi).length < 6) return;
            const good = closed.some((t) => t >= lo && t <= hi);
            lipsRef.current[w] = good; setLips({ ...lipsRef.current });
            if (!good) toast(false, ar ? `«${WORDS[w].plain}»: أطبق شفتيك تمامًا على م/ب` : `«${WORDS[w].plain}»: close your lips fully on م / ب`);
          }, 450);
        }
      }
      if (prevAyah >= 0 && WORDS[np].a > prevAyah && nowT - lastPauseT > 2600) joinedAyah.add(prevAyah);
      shown = np < p ? np : Math.max(shown, np);
      p = np; lastMove = nowT; voicedSince = 0; lostWarned = false; setPos(shown);
      if (prevAyah >= 0 && WORDS[np].a > prevAyah) for (let a = prevAyah; a < WORDS[np].a; a++) commit(a);
    };

    const rec = new SR();
    rec.lang = "ar-SA"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        heardRes[resBase + i] = r[0].transcript;
        if (r.isFinal) for (let k = 1; k < r.length; k++) heardWords(r[k].transcript).forEach((w) => alts.add(w));
        move(follower.hear(r[0].transcript, r.isFinal));
      }
    };
    rec.onend = () => { resBase = heardRes.length; if (active) try { rec.start(); } catch {} };
    rec.onerror = () => {};
    rec.start();

    const iv = setInterval(() => {
      const f = mic.sample(), el = performance.now() - t0;
      if (el < 600) { noise += f.rms; nN++; return; }
      const thr = Math.max((noise / Math.max(nN, 1)) * 2.5, 0.01);
      const loud = f.rms > thr;
      setLevel((l) => [...l.slice(-39), f.rms]);
      const now = performance.now();
      if (loud) voicedSince += FRAME_MS;
      // Smooth follow: between recogniser updates, walk ahead by the reciter's voiced time
      // (at most two words, never past the end of the ayah being recited)
      if (loud) {
        let e = p, budget = voicedSince - 200;
        const curA = p >= 0 ? (WORDS[p].last ? WORDS[p].a + 1 : WORDS[p].a) : 0;
        while (e < p + 2 && e + 1 < WORDS.length && WORDS[e + 1].a === curA && budget >= wordMs(e + 1)) { budget -= wordMs(e + 1); e++; }
        if (e > shown) { shown = e; setPos(e); }
      }
      if (loud && !lostWarned && voicedSince > 7000 && p + 1 < WORDS.length) {
        lostWarned = true;
        toast(false, ar ? `فقدتُ مكانك. أنا عند «${WORDS[p + 1].plain}»، تابع من هناك.` : `I lost your place. I'm at «${WORDS[p + 1].plain}», carry on from there.`);
      }
      if (loud) { if (!seg.length) segStart = (performance.now() - tRec0) / 1000; seg.push(f); quiet = 0; voicedRun += FRAME_MS; }
      else if (seg.length) { quiet += FRAME_MS; seg.push(f); if (quiet === 400) lastPauseT = now; }
      // live madd counter: length of the current steady vowel
      ema = ema ? ema * 0.8 + f.rms * 0.2 : f.rms;
      const steady = loud && Math.abs(f.rms - ema) / ema < 0.35 && f.zcr < 0.16;
      if (steady) { holdMs += FRAME_MS; miss = 0; } else if (++miss > 3) {
        if (holdMs / 1000 / UNIT >= 1.2) judgeHold(holdMs / 1000 / UNIT);
        holdMs = 0;
      }
      const counts = holdMs / 1000 / UNIT;
      setHold(counts >= 0.8 ? counts : 0);
      const w = WORDS[p + 1]?.madd ? WORDS[p + 1] : WORDS[p]?.madd ? WORDS[p] : null;
      setHoldTarget(w?.madd ?? null);
      // segment ends after a pause: assign its audio to the ayah being recited
      if (seg.length && quiet >= 650) {
        if (voicedRun >= 300) {
          const a = WORDS[Math.max(p, shown, 0)].a;
          if (ayahFrames[a].length) ayahFrames[a].push(...Array(20).fill({ rms: 0, zcr: 0, centroid: 0 }));
          ayahFrames[a].push(...seg.slice(0, seg.length - Math.floor(quiet / FRAME_MS) + 3));
          range[a] = [Math.min(range[a][0], segStart - 0.15), Math.max(range[a][1], (performance.now() - tRec0) / 1000 - quiet / 1000 + 0.35)];
          if (p >= 0 && WORDS[p].last && WORDS[p].a === a) commit(a);
          else pending = { a, at: now + 1100 }; // give the recogniser a moment to deliver the last words
        }
        seg = []; quiet = 0; voicedRun = 0;
      }
      if (pending) {
        const last = IDX[pending.a][IDX[pending.a].length - 1];
        if (seg.length && quiet === 0 && voicedRun > 400) pending = null; // they carried on: a pause mid-ayah
        else if (now >= pending.at && (p >= last - 2 || shown >= last)) commit(pending.a);
      }
    }, FRAME_MS);

    function judgeHold(c: number) {
      const w = WORDS[p + 1]?.madd ? WORDS[p + 1] : WORDS[p]?.madd ? WORDS[p] : null;
      if (!w?.madd) return;
      const t = w.madd;
      if (t[0] === 6 && c < 5) toast(false, ar ? `«${w.plain}»: مددت ${c.toFixed(1)}، المطلوب ٦ حركات` : `«${w.plain}»: you held ${c.toFixed(1)}, it needs 6 counts`);
      else if (t[0] === 6) toast(true, ar ? `مدّ لازم ممتاز: ${c.toFixed(1)} حركات` : `Perfect necessary madd: ${c.toFixed(1)} counts`);
      else if (t.length === 1 && t[0] === 2 && c > 3.4) toast(false, ar ? `«${w.plain}»: مدّ طبيعي، حركتان فقط` : `«${w.plain}»: natural madd is only 2 counts`);
    }

    function finish() {
      if (!active) return;
      active = false; clearInterval(iv); camStop();
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = () => {
          const url = URL.createObjectURL(new Blob(chunks, { type: recorder!.mimeType || "audio/webm" }));
          const t: Record<number, UserTake> = {};
          AYAT.forEach((_, a) => { if (range[a][1] > 0) t[a] = { url, start: Math.max(0, range[a][0]), end: range[a][1], times: WORDS.map((w, i) => (w.a === a ? wordT[i] : NaN)).filter((_, i) => WORDS[i].a === a).map((x) => (Number.isFinite(x) ? Math.max(range[a][0], x) : NaN)) }; });
          setTakes(t);
        };
        recorder.stop();
      }
      mic.close(); try { rec.stop(); } catch {}
      setLive(false); summarize(done);
    }
    eng.current = { stop: () => { if (!active) return; const last = p >= 0 ? WORDS[p].a : -1; if (last >= 0) commit(last); finish(); } };
    setLive(true);
  }

  async function summarize(done: Record<number, Result>) {
    const all = Object.values(done);
    if (!all.length) return;
    const score = Math.round(all.reduce((s, r) => s + r.score, 0) / 7);
    const stars = score >= 85 ? 3 : score >= 65 ? 2 : 1;
    award("fatiha", stars); setCelebrate({ stars, score });
    const arids = all.map((r) => r.arid).filter(Boolean);
    const consistent = new Set(arids).size <= 1;
    const perAyah = all.map((r) => ({ ayah: r.a + 1, score: r.score, issues: r.checks.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail}`) }));
    const fallback = ar ? `نتيجتك ${score}٪. ${consistent ? "مدودك عند الوقف متسقة، أحسنت." : "اجعل طول المد عند كل وقف واحدًا."}` : `You scored ${score}%. ${consistent ? "Your stopping madds were consistent, well done." : "Keep the madd at every stop the same length (all 2, all 4 or all 6)."} Work on the ayat marked in red.`;
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, rule: "live recitation of Surah Al-Fatiha", title: "Al-Fatiha tajweed check", ayah: "Al-Fatiha 1:1-7", target: "every word clear; madd ʿāriḍ 2/4/6 consistent at each stop; madd lāzim 6 in ٱلضَّآلِّينَ; natural madd 2", measured: { overallScore: score, ayatChecked: all.length, stopMaddConsistent: consistent, perAyah }, missed: [], stars }) });
      const j = await res.json(); setCoach(res.ok && j.feedback ? { text: j.feedback, ai: true } : { text: fallback, ai: false });
    } catch { setCoach({ text: fallback, ai: false }); }
  }

  const next = WORDS[pos + 1];
  const reached = Object.values(results);
  const tgt = holdTarget ? Math.max(...holdTarget) : 6;

  return (
    <div className="pt-5 pb-40">
      <Link href="/" className="text-sm font-bold text-lilac hover:text-sun">← {ar ? "العودة" : "Back"}</Link>
      <section className="hero mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3" style={{ ["--h" as string]: "#f5a524", ["--lip" as string]: "#9a5a00" }}>
        <h1 className="text-2xl font-extrabold">{ar ? "معلّم الفاتحة المباشر" : "Live Al-Fatiha teacher"} <span className="ms-1 rounded-full bg-white/25 px-2 py-0.5 align-middle text-xs">{ar ? "مباشر · AI" : "LIVE · AI"}</span></h1>
        <ol className="flex flex-wrap gap-2 text-sm font-bold">
          {(ar ? ["اضغط ابدأ واقرأ", "يتابعك كلمة بكلمة ويعدّ المد", "يصحّح كل آية عند الوقف", "قارن مع العفاسي"] : ["Press Start & recite", "Follows you word by word, counts madd", "Corrects each ayah when you stop", "Compare with Alafasy"]).map((t, i) => (
            <li key={t} className="flex items-center gap-1.5 rounded-full bg-white/15 py-1 pe-3 ps-1"><span className="grid h-6 w-6 place-items-center rounded-full bg-white text-xs font-extrabold text-[#9a5a00]">{i + 1}</span>{t}</li>
          ))}
        </ol>
      </section>

      {!ready ? <div className="glass mt-3"><PermissionGate compact kind="mic" state={perm} onAllow={allow} /></div>
        : !srOk && <p className="glass mt-5 p-4 text-center font-bold text-sun">{ar ? "المتابعة المباشرة تحتاج متصفح Chrome." : "Live follow-along needs Google Chrome."}</p>}

      {/* Mushaf */}
      <section className="relative mt-3 rounded-[2rem] border-[6px] border-double border-sun/70 bg-[#1b0a52]/90 p-5 shadow-[0_10px_0_#0b022a,inset_0_0_60px_#7c3aed40] sm:p-8">
        {["top-2 start-2", "top-2 end-2", "bottom-2 start-2", "bottom-2 end-2"].map((c) => <Icon key={c} name="sparkle" className={`absolute ${c} h-6 w-6 text-sun/80`} />)}
        <div className="mx-auto mb-3 max-w-sm rounded-full border-2 border-sun/60 bg-gradient-to-r from-sun/10 via-sun/25 to-sun/10 py-1 text-center"><span className="quran text-3xl text-sun">سُورَةُ ٱلْفَاتِحَةِ</span></div>
        <div className="quran text-center text-[1.9rem] leading-[2.7] sm:text-[2.4rem]" dir="rtl">
          {AYAT.map((ws, a) => {
            const r = results[a];
            return (
              <span key={a}>
                {ws.map((w) => {
                  if (w.end) return (
                    <button key={w.key} onClick={() => new Audio(audioUrl(`1:${a + 1}`)).play().catch(() => {})} title={ar ? "استمع للحصري" : "Listen (Al-Husary)"}
                      className={`mx-1 inline-grid h-11 w-11 place-items-center rounded-full border-2 align-middle text-xl transition ${r ? (r.score >= 80 ? "border-mint bg-mint/25 text-mint" : r.score >= 55 ? "border-sun bg-sun/25 text-sun" : "border-pink bg-pink/25 text-pink") : "border-sun/60 text-sun"}`}>{w.plain}</button>
                  );
                  const i = WORDS.findIndex((x) => x.key === w.key), s = states[i], cur = live && i === pos + 1, passed = live && i <= pos;
                  const cls = cur ? "bg-sun/25 shadow-[0_0_0_2px_#ffc83d] bob" : s === "ok" ? "drop-shadow-[0_0_8px_#3ee0a180]" : s === "skipped" ? "bg-pink/25 underline decoration-pink decoration-wavy decoration-2 underline-offset-[14px]" : s === "unclear" ? "bg-sun/20 underline decoration-sun decoration-dotted decoration-2 underline-offset-[14px]" : passed ? "" : live ? "opacity-45" : "";
                  return <span key={w.key} className={`relative inline-block rounded-xl px-1 transition duration-300 ${cls} ${lips[i] === false ? "ring-2 ring-pink" : ""}`}>{lips[i] !== undefined && <span className={`absolute -top-1 start-0 h-3 w-3 rounded-full ${lips[i] ? "bg-mint" : "bg-pink"}`} title={ar ? "الشفتان" : "Lips"} />}{w.segs.map((x, k) => <span key={k} className={x.c}>{x.t}</span>)}</span>;
                }).reduce<React.ReactNode[]>((acc, el, k) => (k ? [...acc, " ", el] : [el]), [])}{" "}
              </span>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm font-bold">
          {LEGEND.map((x) => <span key={x.c} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1"><span className={`${x.c} text-lg`}>●</span>{ar ? x.ar : x.en}</span>)}
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1"><span className="h-3 w-5 rounded bg-pink/60" />{ar ? "فاتت" : "Skipped"}</span>
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1"><span className="h-3 w-5 rounded bg-sun/50" />{ar ? "غير واضحة" : "Unclear"}</span>
        </div>
      </section>

      {/* Live toasts */}
      <div className="pointer-events-none fixed end-4 top-20 z-40 grid w-[min(92vw,360px)] gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`pop flex items-start gap-2 rounded-2xl p-3 font-bold shadow-[0_5px_0_rgba(0,0,0,.3)] ${t.ok ? "bg-mint text-night" : "bg-white text-night"}`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${t.ok ? "bg-night text-mint" : "bg-pink text-white"}`}><Icon name={t.ok ? "check" : "x"} className="h-4 w-4" /></span>{t.text}
          </div>
        ))}
      </div>

      {/* Per-ayah corrections */}
      {reached.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {reached.sort((x, y) => x.a - y.a).map((r) => (
            <div key={r.a} className="glass pop p-4">
              <div className="flex items-center justify-between"><span className="font-extrabold">{ar ? `الآية ${r.a + 1}` : `Ayah ${r.a + 1}`}</span>
                <span className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${r.score >= 80 ? "bg-mint text-night" : r.score >= 55 ? "bg-sun text-night" : "bg-pink text-white"}`}>{r.score}%</span></div>
              <ul className="mt-2 grid gap-1.5">{r.checks.map((c) => (
                <li key={c.label} className="flex gap-2 text-sm"><span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md ${c.ok ? "bg-mint text-night" : c.warn ? "bg-sun text-night" : "bg-pink text-white"}`}><Icon name={c.ok ? "check" : "x"} className="h-3.5 w-3.5" /></span><span><b>{c.label}:</b> {c.detail}</span></li>
              ))}</ul>
              <CompareAyah a={r.a} words={AYAT[r.a].filter((w) => !w.end)} user={takes[r.a] ?? null} />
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

      {/* Live dock */}
      {ready && srOk && (
        <div className="fixed inset-x-0 bottom-16 z-30 px-4 md:bottom-4">
          <div className="glass mx-auto flex max-w-3xl items-center gap-4 bg-[#1b0a52]/95 p-3 sm:p-4">
            {live ? (
              <button onClick={() => eng.current?.stop()} aria-label="Stop" className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full bg-pink shadow-[0_5px_0_#b81d66]">
                <span className="absolute inset-0 animate-ping rounded-full bg-pink/40" /><span className="relative h-6 w-6 rounded-md bg-white" />
              </button>
            ) : (
              <button onClick={start} className="btn btn-sun shrink-0 text-lg"><Icon name="mic" className="h-6 w-6" />{reached.length ? (ar ? "مرة أخرى" : "Again") : (ar ? "ابدأ" : "Start")}</button>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-lilac">{live ? (ar ? "الكلمة التالية" : "Next word") : (ar ? "جاهز عندما تكون جاهزًا" : "Ready when you are")}</div>
              <div className="quran truncate text-3xl leading-tight text-white">{live && next ? next.segs.map((x, k) => <span key={k} className={x.c}>{x.t}</span>) : "بِسۡمِ ٱللَّهِ"}</div>
              <div className="mt-1 flex h-6 items-center gap-[2px]" aria-hidden>{Array.from({ length: 40 }).map((_, k) => { const v = level[k - (40 - level.length)] ?? 0; return <span key={k} className="w-1 rounded-full bg-sun" style={{ height: `${Math.max(2, Math.min(24, v * 500))}px`, opacity: live ? 1 : 0.3 }} />; })}</div>
            </div>
            <video ref={vidRef} playsInline muted className="hidden" />
            {camOn && <canvas ref={camRef} className="hidden h-20 w-28 shrink-0 rounded-2xl border-2 border-mint object-cover sm:block" />}
            {!live && <button onClick={() => setCamOn((x) => !x)} className={`hidden shrink-0 rounded-2xl px-3 py-2 text-xs font-extrabold sm:block ${camOn ? "bg-mint text-night" : "bg-white/10 text-lilac"}`}><Icon name="camera" className="mx-auto h-5 w-5" />{ar ? "راقب شفتيّ" : "Watch lips"}{camOn ? " ✓" : ""}</button>}
            <div className="relative grid h-20 w-20 shrink-0 place-items-center" title={ar ? "عدّاد المد" : "Madd counter"}>
              <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90"><circle cx="40" cy="40" r="34" fill="none" stroke="#ffffff20" strokeWidth="8" />
                <circle cx="40" cy="40" r="34" fill="none" stroke={holdTarget && hold >= Math.min(...holdTarget) - 0.5 ? "#3ee0a1" : "#ffc83d"} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${Math.min(1, hold / tgt) * 213} 213`} /></svg>
              <div className="text-center leading-none"><div className="text-2xl font-extrabold">{hold ? hold.toFixed(1) : "0"}</div><div className="text-[10px] font-bold text-lilac">{holdTarget ? `/${holdTarget.join("·")}` : ar ? "حركات" : "counts"}</div></div>
            </div>
          </div>
        </div>
      )}
      {celebrate && (
        <Celebration stars={celebrate.stars} onRetry={() => { setCelebrate(null); start(); }}
          rows={[{ label: ar ? "النتيجة" : "Score", value: `${celebrate.score}%` }, { label: ar ? "الآيات" : "Ayat checked", value: `${reached.length}/7` }, { label: "XP", value: `+${celebrate.stars * 10 + 5}` }]}>
          <button onClick={() => setCelebrate(null)} className="btn btn-glass mt-4 w-full">{ar ? "عرض التصحيح المفصّل" : "See the detailed corrections"}</button>
        </Celebration>
      )}
    </div>
  );
}

type SpeechRec = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number; start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};
