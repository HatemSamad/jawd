"use client";
// Live Al-Fatiha teacher: follows the reciter word by word (Follower ported from the Tajweed project + Chrome live
// speech recognition), measures madd lengths live from the microphone, and corrects each ayah the moment it ends.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AYAT, LEGEND, SPECIAL, type Word } from "@/data/fatiha";
import { audioUrl } from "@/data/lessons";
import { analyse, framesFromSamples, openMic, FRAME_MS, type Frame, type Metrics } from "@/lib/audio";
import { Follower, findPauses, segmentsFromTimeline, type TimelinePoint } from "@/lib/recitation-follow";
import { maddCounts, saveUnit, savedUnit } from "@/lib/madd";
import { alignAyah, heardWords, keysFor, verdicts, type Verdict } from "@/lib/fatiha-judge";
import { useLang } from "@/lib/i18n";
import { alreadyGranted } from "@/lib/perm";
import { award } from "@/lib/progress";
import PermissionGate, { type PermState } from "@/components/PermissionGate";
import CompareAyah, { type UserTake } from "@/components/CompareAyah";
import { drawMouth, features, loadFaceLandmarker, resetMouthBox } from "@/lib/face";
import { Icon } from "@/components/Icons";
import { sfx } from "@/lib/sfx";
import ALAFASY from "@/data/alafasy-fatiha.json";

const UNIT = 0.32; // seconds per harakah: median of 7 professional reciters (data/fatiha-experts.json), until Jawd learns yours
type WState = "pending" | "ok" | "skipped" | "unclear";
type Check = { ok: boolean; warn?: boolean; tip?: boolean; label: string; detail: string };
type Result = { a: number; checks: Check[]; score: number; arid: number; m: Metrics; marks: Record<number, Mark>; refined?: boolean };
type Line = { ok: boolean; text: string; w?: number; a?: number };
type MarkKind = "skip" | "unclear" | "madd" | "lips";
type Mark = { kind: MarkKind; text: string };
const PRIORITY: MarkKind[] = ["skip", "madd", "unclear", "lips"];
let wordAudio: HTMLAudioElement | null = null;
function playAlafasyWord(a: number, k: number) {
  const seg = ALAFASY[a]?.segs[k]; if (!seg) return;
  wordAudio?.pause(); const au = new Audio(ALAFASY[a].url); wordAudio = au;
  au.addEventListener("loadedmetadata", () => { au.currentTime = seg[0] / 1000; au.play().catch(() => {}); });
  au.addEventListener("timeupdate", () => { if (au.currentTime * 1000 >= seg[1] + 120) au.pause(); });
}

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
  const [line, setLine] = useState<Line | null>(null);
  const [refining, setRefining] = useState(false);
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [sheet, setSheet] = useState<{ w?: number; a?: number } | null>(null);
  const marksRef = useRef<Record<number, Mark>>({});
  const [coach, setCoach] = useState<{ text: string; ai: boolean } | null>(null);
  const [celebrate, setCelebrate] = useState<{ stars: number; score: number } | null>(null);
  const [takes, setTakes] = useState<Record<number, UserTake>>({});
  const [camOn, setCamOn] = useState(false);
  const [, setLips] = useState<Record<number, boolean>>({});
  const reviewRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLCanvasElement>(null);
  const vidRef = useRef<HTMLVideoElement>(null);
  const lipsRef = useRef<Record<number, boolean>>({});
  const eng = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => eng.current?.stop(), []);

  // One message at a time, in the dock, pointing at the word (replaces the old stacked popups)
  const toast = (ok: boolean, text: string, w?: number, a?: number) => { setLine({ ok, text, w, a }); if (ok) sfx.correct(); };
  const mark = (i: number, m: Mark) => {
    const old = marksRef.current[i];
    if (old && PRIORITY.indexOf(old.kind) <= PRIORITY.indexOf(m.kind)) return;
    marksRef.current = { ...marksRef.current, [i]: m }; setMarks(marksRef.current);
  };

  const KIND: Record<MarkKind, string> = ar
    ? { skip: "تركتَها", madd: "طول المدّ", unclear: "غير واضحة", lips: "الشفتان" }
    : { skip: "left out", madd: "madd length", unclear: "not clear", lips: "lips" };
  const KIND_STYLE: Record<MarkKind, string> = {
    skip: "bg-pink/25 underline decoration-pink decoration-wavy decoration-[3px] underline-offset-[14px]",
    madd: "bg-orange/25 underline decoration-orange decoration-[3px] underline-offset-[14px]",
    unclear: "bg-sun/20 underline decoration-sun decoration-dotted decoration-[3px] underline-offset-[14px]",
    lips: "bg-pink/15 underline decoration-pink decoration-dashed decoration-[3px] underline-offset-[14px]",
  };

  async function allow() {
    setPerm("waiting");
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); setReady(true); }
    catch { setPerm("denied"); }
  }

  function evaluate(a: number, frames: Frame[], noise: number, sim: number[], alts: Set<string>, secPerSyl: number, joined: boolean, units: number[]): Result & { v: Verdict[]; unit: number } {
    const m = analyse(frames, noise, UNIT);
    // madd lengths in the reciter's own counts (see lib/madd.ts)
    const shortSyl = IDX[a].reduce((x, i) => x + syllables(WORDS[i].plain), 0);
    const md = maddCounts(frames, noise, shortSyl, IDX[a].filter((i) => WORDS[i].madd).length, units, savedUnit() ?? UNIT);
    m.endCounts = md.endCounts; m.innerCounts = SPECIAL[a]?.kind === "lazim" ? md.lateCounts : md.innerCounts; m.firstCounts = md.firstCounts;
    const idx = IDX[a];
    const syl = idx.map((i) => syllables(WORDS[i].plain)), total = syl.reduce((x, y) => x + y, 0);
    const v = verdicts(EXP[a], sim, alts, m.voicedSec, total * secPerSyl, (run) => run.reduce((x, k) => x + syl[k], 0) / total);
    const skipped = idx.filter((_, k) => v[k] === "skipped"), unclear = idx.filter((_, k) => v[k] === "unclear");
    const names = (l: number[]) => l.map((i) => WORDS[i].plain).join(ar ? "، " : " · ");
    const marks: Record<number, Mark> = {};
    skipped.forEach((i) => (marks[i] = { kind: "skip", text: ar ? "تركتَ هذه الكلمة. اقرأها في مكانها." : "You left this word out. Recite it in its place." }));
    unclear.forEach((i) => (marks[i] = { kind: "unclear", text: ar ? "لم أسمع هذه الكلمة بوضوح. انطق كل حرف كاملًا وبصوت واضح." : "I couldn't hear this word clearly. Pronounce every letter fully, in a clear voice." }));
    const checks: Check[] = [];
    checks.push(skipped.length ? { ok: false, label: ar ? "الكلمات" : "Words", detail: ar ? `تركتَ: ${names(skipped)}${unclear.length ? `، ولم تتضح: ${names(unclear)}` : ""}` : `You left out: ${names(skipped)}${unclear.length ? `. Not clear: ${names(unclear)}` : ""}` }
      : unclear.length ? { ok: false, warn: true, label: ar ? "الكلمات" : "Words", detail: ar ? `لم أسمع بوضوح: ${names(unclear)}. أعطِ كل حرف حقه.` : `I couldn't hear clearly: ${names(unclear)}. Pronounce every letter fully.` }
      : { ok: true, label: ar ? "الكلمات" : "Words", detail: ar ? "كل الكلمات صحيحة وواضحة" : "Every word clear and in order" });
    // Madd checks are deliberately tolerant: a microphone measurement of a held vowel wobbles by about one count,
    // so only lengths that are CLEARLY wrong are marked. Madd ʿāriḍ at the stop may be 2, 4 or 6: any of them is right.
    const c = m.endCounts, near = [2, 4, 6].reduce((x, y) => (Math.abs(y - c) < Math.abs(x - c) ? y : x));
    const measured = c > 0;
    const endOk = !measured || (c >= 1.1 && c <= 7.8); // 2, 4 and 6 are all right; past ~7.8 counts (with ±1 count of mic noise) is clearly over 6
    const endSoft = measured && endOk && c > 6.8;
    checks.push({ ok: endOk, warn: !endOk, label: ar ? "المدّ العارض عند الوقف" : "Madd at the stop",
      detail: !measured ? (ar ? "لم أقِس المدّ هنا بوضوح" : "Couldn't measure this one clearly")
        : c < 1.1 ? (ar ? `لم تمدّ قبل الوقف (≈ ${c.toFixed(1)}). امدد ٢ أو ٤ أو ٦ حركات.` : `Not stretched before the stop (≈ ${c.toFixed(1)}). Hold it 2, 4 or 6 counts.`)
        : c > 7.8 ? (ar ? `طويل جدًا (≈ ${c.toFixed(1)}). أقصاه ٦ حركات.` : `Much too long (≈ ${c.toFixed(1)}). The most is 6 counts.`)
        : endSoft ? (ar ? `≈ ${c.toFixed(1)}: طويل قليلًا. أقصاه ٦ حركات.` : `≈ ${c.toFixed(1)}: a little long. 6 counts is the most.`) : (ar ? `≈ ${near} حركات ✓` : `≈ ${near} counts ✓`) });
    if (endSoft) checks[checks.length - 1].warn = true;
    const lastI = idx[idx.length - 1];
    if (!endOk && !marks[lastI]) marks[lastI] = { kind: "madd", text: (ar ? "المدّ العارض عند الوقف: " : "Madd at the stop: ") + checks[checks.length - 1].detail };
    const sp = SPECIAL[a];
    if (sp?.kind === "lazim") {
      const v = m.innerCounts, clearlyShort = v > 0 && v < 3.2; // a mic reading of a 6-count hold can come out near 4.5: only a clearly short one is marked
      if (clearlyShort) { const wi = idx.find((i) => WORDS[i].madd?.[0] === 6) ?? lastI; marks[wi] = { kind: "madd", text: ar ? `المدّ اللازم في ٱلضَّآلِّينَ ست حركات، ومددته ≈ ${v.toFixed(1)} فقط. امدد الألف قبل اللام المشددة طويلًا.` : `The necessary madd in ٱلضَّآلِّينَ is 6 counts; you held about ${v.toFixed(1)}. Stretch the aa before the doubled lam much longer.` }; }
      checks.push({ ok: !clearlyShort, warn: v >= 3.2 && v < 4.5, label: ar ? "المدّ اللازم ٦" : "Necessary madd (6)",
        detail: v === 0 ? (ar ? "لم أقِسه بوضوح" : "Couldn't measure it clearly") : clearlyShort ? (ar ? `≈ ${v.toFixed(1)} فقط. يجب ست حركات.` : `Only ≈ ${v.toFixed(1)} counts. It must be 6.`) : v < 5 ? (ar ? `≈ ${v.toFixed(1)}، جيد. اجعله ستًّا كاملة.` : `≈ ${v.toFixed(1)}, good. Aim for a full 6.`) : `≈ ${v.toFixed(1)} ✓` });
    }
    if (sp?.kind === "tabii") {
      const v = m.firstCounts, tooLong = v >= 4.2, soft = !tooLong && v >= 3.4;
      if (tooLong) marks[idx[0]] = { kind: "madd", text: ar ? `المدّ الطبيعي في مَٰلِكِ حركتان فقط، وكان ≈ ${v.toFixed(1)}.` : `The natural madd in مَٰلِكِ is just 2 counts; yours was about ${v.toFixed(1)}.` };
      checks.push({ ok: !tooLong, warn: tooLong || soft, label: ar ? "المدّ الطبيعي ٢" : "Natural madd (2)", detail: tooLong ? (ar ? `≈ ${v.toFixed(1)}: أطول من اللازم في مَٰلِكِ.` : `≈ ${v.toFixed(1)}: too long in مَٰلِكِ (2 counts).`) : soft ? (ar ? `≈ ${v.toFixed(1)}: قصّره قليلًا، حركتان فقط.` : `≈ ${v.toFixed(1)}: a touch long, keep it to 2.`) : (ar ? "حركتان ✓" : "2 counts ✓") });
    }
    // Every other madd inside an ayah of Al-Fatiha is a natural madd (2 counts). A held vowel mid-ayah of 4.5+ counts
    // is a real over-stretch: name the nearest madd word by its position in the ayah.
    if (!sp && !joined && md.innerFrac >= 0 && m.innerCounts >= 3.6) {
      const v = m.innerCounts, cum: number[] = []; let acc = 0;
      syl.forEach((x) => { cum.push((acc + x / 2) / total); acc += x; });
      const cands = idx.map((i, k) => ({ i, k })).filter(({ i }) => WORDS[i].madd?.length === 1 && WORDS[i].madd![0] === 2 && !WORDS[i].last);
      const pick = cands.sort((x, y) => Math.abs(cum[x.k] - md.innerFrac) - Math.abs(cum[y.k] - md.innerFrac))[0];
      if (pick) {
        const clear = v >= 4.5, w = WORDS[pick.i].plain;
        if (clear && !marks[pick.i]) marks[pick.i] = { kind: "madd", text: ar ? `المدّ الطبيعي في «${w}» حركتان فقط، ومددته ≈ ${v.toFixed(1)}.` : `The natural madd in «${w}» is 2 counts; you held about ${v.toFixed(1)}.` };
        checks.push({ ok: !clear, warn: true, label: ar ? "المدّ الطبيعي ٢" : "Natural madd (2)", detail: clear ? (ar ? `«${w}»: ≈ ${v.toFixed(1)}، أطول من اللازم.` : `«${w}»: ≈ ${v.toFixed(1)} counts, too long (2).`) : (ar ? `«${w}»: ≈ ${v.toFixed(1)}، قصّره قليلًا.` : `«${w}»: ≈ ${v.toFixed(1)}, a touch long. Keep it to 2.`) });
      }
    }
    const lipW = idx.filter((i) => i in lipsRef.current);
    if (lipW.length) { const good = lipW.filter((i) => lipsRef.current[i]).length; checks.push({ ok: good === lipW.length, warn: good < lipW.length, label: ar ? "الشفتان في م/ب" : "Lips on م / ب", detail: good === lipW.length ? (ar ? `أطبقت الشفتين في كل الكلمات (${good}/${lipW.length}) ✓` : `Lips closed fully in every word (${good}/${lipW.length}) ✓`) : (ar ? `لم تُطبق الشفتين في: ${lipW.filter((i) => !lipsRef.current[i]).map((i) => WORDS[i].plain).join("، ")}` : `Lips didn't fully close in: ${lipW.filter((i) => !lipsRef.current[i]).map((i) => WORDS[i].plain).join(" · ")}`) }); }
    const minDur = syllables(idx.map((i) => WORDS[i].plain).join(" ")) * 0.16;
    if (m.longestPauseMs > 900 && a !== 6) checks.push({ ok: false, warn: true, label: ar ? "وقفة في الوسط" : "Pause mid-ayah", detail: ar ? "حاول قراءة الآية بنفَس واحد." : "Try the ayah in one breath." });
    if (joined) checks.push({ ok: false, warn: true, tip: true, label: ar ? "الوقف على رأس الآية" : "Stop at the ayah end", detail: ar ? "وصلتَ هذه الآية بما بعدها. السنّة الوقوف على رأس كل آية." : "You joined this ayah to the next. The Sunnah is to stop at the end of every ayah." });
    const wordScore = (v.filter((x) => x === "ok").length + 0.5 * unclear.length) / idx.length;
    const other = checks.slice(1).filter((x) => !x.tip);
    const score = Math.round(100 * (0.55 * wordScore + 0.45 * (other.filter((x) => x.ok).length / Math.max(other.length, 1))));
    return { a, checks, score, arid: measured && endOk ? c : 0, m, v, marks, unit: md.here };
  }

  async function start() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) { setSrOk(false); return; }
    setStates(WORDS.map(() => "pending")); setPos(-1); setResults({}); setCoach(null); setCelebrate(null); setLine(null); setSheet(null); setMarks({}); marksRef.current = {};
    setTakes({}); setLips({}); lipsRef.current = {};
    const mic = await openMic();
    // record the take so it can be compared with Sheikh Mishary Alafasy afterwards
    const chunks: Blob[] = [];
    let recorder: MediaRecorder | null = null;
    // Live word-following via Deepgram nova-3 (the Tajweed project's setup) when configured; Chrome's recogniser otherwise.
    let dg: WebSocket | null = null, dgOpen = false, dgSent = 0, dgBusy = false, useDG = false;
    const dgFlush = async () => {
      if (!dg || !dgOpen || dgBusy) return; dgBusy = true;
      try { while (dgSent < chunks.length && dg.readyState === 1) dg.send(await chunks[dgSent++].arrayBuffer()); } finally { dgBusy = false; }
    };
    try { recorder = new MediaRecorder(mic.stream); recorder.ondataavailable = (e) => { chunks.push(e.data); void dgFlush(); }; recorder.start(100); } catch {}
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
    const units: number[] = savedUnit() ? [savedUnit()!] : []; let unit = savedUnit() ?? UNIT; // the reciter's own harakah length, learned per ayah
    let voicedSince = 0, lostWarned = false, lastPauseT = performance.now(), pending: { a: number; at: number } | null = null;
    const joinedAyah = new Set<number>();
    const timeline: TimelinePoint[] = []; // (recording time, word) for the precise second pass
    const inputs: Record<number, { sim: number[]; joined: boolean }> = {};
    const wordMs = (i: number) => syllables(WORDS[i].plain) * secPerSyl * 1000 + (WORDS[i].madd && !WORDS[i].last ? (Math.min(...WORDS[i].madd!) - 1) * unit * 1000 : 0);
    const ayahFrames: Frame[][] = AYAT.map(() => []);
    const ayahSegs: { f: Frame[]; t0: number; t1: number }[][] = AYAT.map(() => []);
    const done: Record<number, Result & { v?: Verdict[] }> = {};
    let noise = 0, nN = 0, seg: Frame[] = [], quiet = 0, voicedRun = 0, holdMs = 0, miss = 0, ema = 0, lastPitch = 0, cHold = 0;
    const t0 = performance.now();

    const fromOf: Record<number, number> = {};
    // Chrome often delivers the LAST word of an ayah after Jawd has already judged it (ٱلرَّحِيمِ, ٱلدِّينِ,
    // ٱلضَّآلِّينَ). Whenever new words arrive, look again at the last judged ayat and clear any word that has now
    // been heard after all.
    const relook = () => {
      const keys = Object.keys(done).map(Number); if (!keys.length) return;
      const top = Math.max(...keys), heard = heardRes.flatMap((t) => heardWords(t ?? ""));
      for (const a of keys.filter((k) => k >= top - 1)) {
        const r = done[a]; if (!r?.v || r.v.every((x) => x === "ok")) continue; const v = r.v;
        const { sim } = alignAyah(EXP[a], heard, fromOf[a] ?? 0);
        let changed = false;
        v.forEach((x, k) => {
          if (x === "ok" || sim[k] < 0.6) return;
          const i = IDX[a][k]; v[k] = "ok"; st[i] = "ok"; changed = true;
          const mk = marksRef.current[i];
          if (mk && (mk.kind === "skip" || mk.kind === "unclear")) { const nm = { ...marksRef.current }; delete nm[i]; marksRef.current = nm; delete r.marks[i]; }
        });
        if (!changed) continue;
        const bad = v.filter((x) => x !== "ok").length;
        if (!bad) { r.checks[0] = { ok: true, label: ar ? "الكلمات" : "Words", detail: ar ? "كل الكلمات صحيحة وواضحة" : "Every word clear and in order" }; r.score = Math.min(100, r.score + 15); }
        st = [...st]; setStates(st); setMarks(marksRef.current); setResults({ ...done });
        if (!bad && !Object.keys(r.marks).length) toast(true, `${ar ? `الآية ${a + 1}` : `Ayah ${a + 1}`}: ${ar ? "ممتاز! ما شاء الله" : "excellent, ma sha Allah!"}`);
      }
    };
    const commit = (a: number) => {
      pending = null;
      if (done[a] || !ayahFrames[a].length) return;
      const heard = heardRes.flatMap((t) => heardWords(t ?? ""));
      fromOf[a] = Math.max(0, cursor - 1);
      const { sim, end } = alignAyah(EXP[a], heard, fromOf[a]);
      if (sim.some((x) => x > 0)) cursor = Math.max(cursor, end);
      inputs[a] = { sim, joined: joinedAyah.has(a) };
      const r = evaluate(a, ayahFrames[a], noise / Math.max(nN, 1), sim, alts, secPerSyl, joinedAyah.has(a), units);
      if (r.unit >= 0.17 && r.unit <= 0.55) { units.push(r.unit); unit = [...units].sort((x, y) => x - y)[Math.floor(units.length / 2)]; }
      // learn the reciter's own pace from cleanly recited ayat
      if (r.v.every((x) => x === "ok") && r.m.voicedSec > 0.5) { pace.push(r.m.voicedSec / IDX[a].reduce((x, i) => x + syllables(WORDS[i].plain), 0)); const srt = [...pace].sort((x, y) => x - y); secPerSyl = Math.min(0.35, Math.max(0.12, srt[Math.floor(srt.length / 2)])); }
      st = [...st]; IDX[a].forEach((i, k) => (st[i] = r.v[k])); setStates(st);
      done[a] = r; setResults({ ...done });
      Object.entries(r.marks).forEach(([i, m]) => mark(+i, m));
      const top = Object.entries(r.marks).sort((x, y) => PRIORITY.indexOf(x[1].kind) - PRIORITY.indexOf(y[1].kind))[0];
      const bad = r.checks.find((c) => !c.ok && !c.tip);
      const n = ar ? `الآية ${a + 1}` : `Ayah ${a + 1}`;
      if (top) toast(false, `${n} · «${WORDS[+top[0]].plain}»: ${KIND[top[1].kind]}. ${ar ? "اضغط الكلمة" : "Tap the word"}`, +top[0]);
      else if (bad) toast(false, `${n}: ${bad.detail}`, undefined, a);
      else toast(true, `${n}: ${ar ? "ممتاز! ما شاء الله" : "excellent, ma sha Allah!"}`);
      if (a === 6 || Object.keys(done).length === 7) finish();
    };
    // The tracker jumped over whole ayat (the recogniser lost you for a while): the audio recorded meanwhile was
    // filed under the first one. Hand its pauses-separated pieces back out to each ayah in order, by length,
    // so every ayah is still judged on its own recitation.
    const redistribute = (from: number, to: number) => {
      const segs = ayahSegs[from].filter((x) => !done[from]);
      const ays = Array.from({ length: to - from }, (_, k) => from + k).filter((a) => !done[a]);
      if (ays.length < 2 || !segs.length) return;
      const w = ays.map((a) => IDX[a].reduce((x, i) => x + syllables(WORDS[i].plain), 0));
      const W = w.reduce((x, y) => x + y, 0);
      const pieces: { f: Frame[]; t0: number; t1: number }[] = [...segs];
      // too few pauses: split the longest pieces until every ayah can get one
      while (pieces.length < ays.length) {
        const k = pieces.reduce((m, x, i) => (x.f.length > pieces[m].f.length ? i : m), 0), x = pieces[k], h = Math.floor(x.f.length / 2), tm = (x.t0 + x.t1) / 2;
        if (h < 4) break;
        pieces.splice(k, 1, { f: x.f.slice(0, h), t0: x.t0, t1: tm }, { f: x.f.slice(h), t0: tm, t1: x.t1 });
      }
      const total = pieces.reduce((x, y) => x + y.f.length, 0);
      const out: typeof pieces[] = ays.map(() => []);
      let acc = 0, ai = 0, bound = (w[0] / W) * total;
      pieces.forEach((x, k) => {
        const left = pieces.length - k, need = ays.length - ai - (out[ai].length ? 1 : 0);
        while (ai < ays.length - 1 && out[ai].length && (acc + x.f.length / 2 > bound || left <= need - 1)) { ai++; bound += (w[ai] / W) * total; }
        out[ai].push(x); acc += x.f.length;
      });
      ays.forEach((a, k) => {
        ayahSegs[a] = out[k]; ayahFrames[a] = [];
        out[k].forEach((x, j) => { if (j) ayahFrames[a].push(...Array(20).fill({ rms: 0, zcr: 0, centroid: 0 })); ayahFrames[a].push(...x.f); });
        range[a] = out[k].length ? [out[k][0].t0, out[k][out[k].length - 1].t1] : [Infinity, 0];
      });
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
        timeline.push({ t: (nowT - tRec0) / 1000, w: np });
        const prevT = lastMove;
        if (camOn && /[مب]/.test(WORDS[np].plain)) {
          const w = np;
          setTimeout(() => {
            const lo = prevT - 900, hi = nowT + 400;
            if (seen.filter((t) => t >= lo && t <= hi).length < 6) return;
            const good = closed.some((t) => t >= lo && t <= hi);
            lipsRef.current[w] = good; setLips({ ...lipsRef.current });
            if (!good) mark(w, { kind: "lips", text: ar ? "لم تنطبق شفتاك تمامًا على الميم أو الباء في هذه الكلمة. أطبقهما بإحكام لحظة." : "Your lips didn't fully close on the م or ب in this word. Press them together firmly for a moment." });
            if (!good) toast(false, ar ? `«${WORDS[w].plain}»: أطبق شفتيك تمامًا على م/ب` : `«${WORDS[w].plain}»: close your lips fully on م / ب`, w);
          }, 450);
        }
      }
      if (prevAyah >= 0 && WORDS[np].a > prevAyah && nowT - lastPauseT > 2600) joinedAyah.add(prevAyah);
      shown = np < p ? np : Math.max(shown, np);
      p = np; lastMove = nowT; voicedSince = 0; lostWarned = false; setPos(shown);
      if (prevAyah >= 0 && WORDS[np].a > prevAyah + 1) redistribute(prevAyah, WORDS[np].a);
      if (prevAyah >= 0 && WORDS[np].a > prevAyah) for (let a = prevAyah; a < WORDS[np].a; a++) commit(a);
    };

    // Chrome's live (interim) guesses autocomplete Al-Fatiha ahead of the reciter, so they may only move the
    // highlight one word at a time, and never into the next ayah. Crossing an ayah needs a final result, a real
    // pause after the last word, or voice clearly continuing past the last word.
    const gate = (np: number, final: boolean) => {
      if (np <= p) return np;
      const curA = p >= 0 ? WORDS[p].a : 0;
      const lastOfCur = IDX[curA][IDX[curA].length - 1];
      const lead = np - p;
      // A big lead means the tracker re-locked on several agreeing words (you really are further on):
      // follow it, ayah boundaries included, staying a word behind its leading edge on interim guesses.
      if (lead >= 3) return final ? np : np - 1;
      // A small lead may be Chrome autocompleting ahead: one word at a time inside the ayah.
      if (!final) np = Math.min(np, p + (useDG ? 2 : 1));
      if (WORDS[np].a > curA) {
        const atEnd = p >= lastOfCur;
        const paused = lastPauseT > lastMove - 300;
        const carriedOn = voicedSince > wordMs(p) + 900;
        if (!atEnd && !final) return Math.min(np, lastOfCur);
        if (atEnd && !final && !paused && !carriedOn) return p;
      }
      return np;
    };
    const rec = new SR();
    rec.lang = "ar-SA"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        heardRes[resBase + i] = r[0].transcript;
        if (r.isFinal) for (let k = 1; k < r.length; k++) heardWords(r[k].transcript).forEach((w) => alts.add(w));
        move(gate(follower.hear(r[0].transcript, r.isFinal), r.isFinal));
      }
      relook();
    };
    rec.onend = () => { resBase = heardRes.length; if (active && !useDG) try { rec.start(); } catch {} };
    rec.onerror = () => {};
    rec.start();
    (async () => {
      try {
        const res = await fetch("/api/deepgram-token", { method: "POST" });
        if (!res.ok || !active) return;
        const { key, scheme } = await res.json();
        const ws = new WebSocket("wss://api.deepgram.com/v1/listen?model=nova-3&language=ar&interim_results=true&punctuate=false&smart_format=false", [scheme === "bearer" ? "bearer" : "token", key]);
        ws.binaryType = "arraybuffer"; dg = ws;
        let base = 0;
        ws.onopen = () => {
          dgOpen = true; useDG = true; try { rec.stop(); } catch {}
          base = heardRes.length; void dgFlush();
        };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data as string); const alt = msg?.channel?.alternatives?.[0]; const t: string = alt?.transcript ?? "";
            if (!t) { if (msg?.is_final) base = heardRes.length; return; }
            const fin = !!msg.is_final;
            heardRes[base] = t; if (fin) base++;
            move(gate(follower.hear(t, fin), fin)); relook();
          } catch {}
        };
        ws.onclose = () => { dgOpen = false; if (useDG && active) { useDG = false; resBase = heardRes.length; try { rec.start(); } catch {} } };
        ws.onerror = () => {};
      } catch {}
    })();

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
        let e = p, budget = voicedSince - 350;
        const curA = p >= 0 ? WORDS[p].a : 0;
        while (e < p + 1 && e + 1 < WORDS.length && WORDS[e + 1].a === curA && !WORDS[e + 1].last && budget >= wordMs(e + 1)) { budget -= wordMs(e + 1); e++; }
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
      // a held vowel: same pitch frame to frame, not much louder/quieter, and not the darker nasal hum after it
      const pv = f.pitch ?? 0;
      const pitchHeld = pv > 0 && lastPitch > 0 && Math.abs(pv - lastPitch) / pv < 0.08;
      if (pitchHeld && holdMs < 200) cHold = cHold ? cHold * 0.7 + f.centroid * 0.3 : f.centroid;
      const steady = loud && f.zcr < 0.16 && Math.abs(f.rms - ema) / ema < 0.5 && (pv ? pitchHeld && (!cHold || f.centroid > cHold * 0.7) : Math.abs(f.rms - ema) / ema < 0.35);
      lastPitch = pv;
      if (steady) { holdMs += FRAME_MS; miss = 0; } else if (++miss > 3) {
        if (holdMs / 1000 / unit >= 1.2) judgeHold(holdMs / 1000 / unit);
        holdMs = 0; cHold = 0;
      }
      const counts = holdMs / 1000 / unit;
      setHold(counts >= 0.8 ? counts : 0);
      const w = WORDS[p + 1]?.madd ? WORDS[p + 1] : WORDS[p]?.madd ? WORDS[p] : null;
      setHoldTarget(w?.madd ?? null);
      // segment ends after a pause: assign its audio to the ayah being recited
      if (seg.length && quiet >= 650) {
        if (voicedRun >= 300) {
          const a = WORDS[Math.max(p, shown, 0)].a;
          if (ayahFrames[a].length) ayahFrames[a].push(...Array(20).fill({ rms: 0, zcr: 0, centroid: 0 }));
          ayahFrames[a].push(...seg.slice(0, seg.length - Math.floor(quiet / FRAME_MS) + 3));
          ayahSegs[a].push({ f: seg.slice(0, seg.length - Math.floor(quiet / FRAME_MS) + 3), t0: segStart - 0.15, t1: (performance.now() - tRec0) / 1000 - quiet / 1000 + 0.35 });
          range[a] = [Math.min(range[a][0], segStart - 0.15), Math.max(range[a][1], (performance.now() - tRec0) / 1000 - quiet / 1000 + 0.35)];
          if (p >= 0 && WORDS[p].last && WORDS[p].a === a) commit(a);
          else pending = { a, at: now + 1100 }; // give the recogniser a moment to deliver the last words
        }
        seg = []; quiet = 0; voicedRun = 0;
      }
      if (pending) {
        const last = IDX[pending.a][IDX[pending.a].length - 1];
        if (seg.length && quiet === 0 && voicedRun > 400) pending = null; // they carried on: a pause mid-ayah
        else if (now >= pending.at && (p >= last || (now >= pending.at + 2000 && (p >= last - 2 || shown >= last)))) commit(pending.a);
      }
    }, FRAME_MS);

    function judgeHold(c: number) {
      const w = WORDS[p + 1]?.madd ? WORDS[p + 1] : WORDS[p]?.madd ? WORDS[p] : null;
      if (!w?.madd) return;
      const t = w.madd;
      const wi = WORDS.indexOf(w);
      if (t[0] === 6 && c >= 5) toast(true, ar ? `مدّ لازم ممتاز: ${c.toFixed(1)} حركات` : `Perfect necessary madd: ${c.toFixed(1)} counts`);
    }

    // Precise second pass: decode the whole take, cut it into ayat from the word timeline + the real pauses
    // (segmentsFromTimeline, the Tajweed project's method), and re-measure every ayah on clean audio.
    async function refine(blob: Blob) {
      const keys = Object.keys(done).map(Number);
      if (!keys.length || follower.first < 0) return;
      setRefining(true);
      try {
        const ac = new AudioContext();
        const audio = await ac.decodeAudioData(await blob.arrayBuffer()); ac.close();
        const data = audio.getChannelData(0), sr = audio.sampleRate, duration = audio.duration;
        const fr = framesFromSamples(data, sr);
        const segs = segmentsFromTimeline({ duration, offsets: STARTS, timeline, first: follower.first, last: follower.last, pauses: findPauses(data, sr, duration, 0.25), lag: "measure" });
        if (!segs) return;
        const q = fr.map((f) => f.rms).sort((x, y) => x - y), nz = Math.max(q[Math.floor(q.length * 0.1)] ?? 0, 1e-4);
        for (const a of keys) {
          const sg = segs[a];
          if (!sg || sg.end - sg.start < 0.6 || !inputs[a]) continue;
          const slice = fr.slice(Math.floor((sg.start * 1000) / FRAME_MS), Math.ceil((sg.end * 1000) / FRAME_MS));
          const r = evaluate(a, slice, nz, inputs[a].sim, alts, secPerSyl, inputs[a].joined, units);
          // keep the live verdict when the clean cut found less speech than the live pass did (a bad cut)
          if (r.m.voicedSec < done[a].m.voicedSec * 0.6) continue;
          done[a] = { ...r, refined: true };
        }
        const lips = Object.fromEntries(Object.entries(marksRef.current).filter(([, m]) => m.kind === "lips"));
        marksRef.current = lips;
        Object.values(done).forEach((r) => Object.entries(r.marks).forEach(([i, m]) => mark(+i, m)));
        setMarks(marksRef.current);
        st = [...st]; Object.values(done).forEach((r) => { const v = (r as Result & { v?: Verdict[] }).v; if (v) IDX[r.a].forEach((i, k) => (st[i] = v[k])); }); setStates(st);
        setResults({ ...done });
      } catch (e) { console.warn("refine failed, keeping live results", e); }
      finally { setRefining(false); }
    }

    function finish() {
      if (!active) return;
      active = false; clearInterval(iv); camStop(); saveUnit(unit);
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = () => {
          const url = URL.createObjectURL(new Blob(chunks, { type: recorder!.mimeType || "audio/webm" }));
          const t: Record<number, UserTake> = {};
          AYAT.forEach((_, a) => { if (range[a][1] > 0) t[a] = { url, start: Math.max(0, range[a][0]), end: range[a][1], times: WORDS.map((w, i) => (w.a === a ? wordT[i] : NaN)).filter((_, i) => WORDS[i].a === a).map((x) => (Number.isFinite(x) ? Math.max(range[a][0], x) : NaN)) }; });
          setTakes(t);
          refine(new Blob(chunks, { type: recorder!.mimeType || "audio/webm" })).finally(() => summarize(done));
        };
        recorder.stop();
      } else summarize(done);
      mic.close(); try { rec.stop(); } catch {}
      try { dg?.send(JSON.stringify({ type: "CloseStream" })); dg?.close(); } catch {}
      setLive(false);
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
    // consistent unless the stops clearly differ (e.g. 2 vs 6); 4 vs 4.8 is measurement noise
    const consistent = arids.length < 2 || Math.max(...arids) / Math.min(...arids) <= 1.8;
    const perAyah = all.map((r) => ({ ayah: r.a + 1, score: r.score, issues: r.checks.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail}`) }));
    const fallback = ar ? `نتيجتك ${score}٪. ${consistent ? "مدودك عند الوقف متسقة، أحسنت." : "اجعل طول المد عند كل وقف واحدًا."}` : `You scored ${score}%. ${consistent ? "Your stopping madds were consistent, well done." : "Keep the madd at every stop the same length (all 2, all 4 or all 6)."} Work on the ayat marked in red.`;
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, rule: "live recitation of Surah Al-Fatiha", title: "Al-Fatiha tajweed check", ayah: "Al-Fatiha 1:1-7", target: "every word clear; madd ʿāriḍ 2/4/6 consistent at each stop; madd lāzim 6 in ٱلضَّآلِّينَ; natural madd 2", measured: { overallScore: score, ayatChecked: all.length, stopMaddConsistent: consistent, perAyah }, missed: [], stars }) });
      const j = await res.json(); setCoach(res.ok && j.feedback ? { text: j.feedback, ai: true } : { text: fallback, ai: false });
    } catch { setCoach({ text: fallback, ai: false }); }
  }

  useEffect(() => { if (celebrate) setTimeout(() => reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); }, [celebrate]);
  const next = WORDS[pos + 1];
  const reached = Object.values(results);
  const tgt = holdTarget ? Math.max(...holdTarget) : 6;

  return (
    <div className="pt-2 pb-40">
      <Link href="/" className="text-sm font-bold text-lilac hover:text-sun">← {ar ? "العودة" : "Back"}</Link>
      <section className="hero mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2" style={{ ["--h" as string]: "#f5a524", ["--lip" as string]: "#9a5a00" }}>
        <h1 className="text-xl font-extrabold">{ar ? "معلّم الفاتحة المباشر" : "Live Al-Fatiha teacher"} <span className="ms-1 rounded-full bg-white/25 px-2 py-0.5 align-middle text-xs">{ar ? "مباشر · AI" : "LIVE · AI"}</span></h1>
        <ol className="flex flex-wrap gap-1.5 text-xs font-bold">
          {(ar ? ["اضغط ابدأ واقرأ", "يتابعك كلمة بكلمة ويعدّ المد", "يصحّح كل آية عند الوقف", "قارن مع العفاسي"] : ["Press Start & recite", "Follows you word by word, counts madd", "Corrects each ayah when you stop", "Compare with Alafasy"]).map((t, i) => (
            <li key={t} className="flex items-center gap-1.5 rounded-full bg-white/15 py-0.5 pe-2.5 ps-0.5"><span className="grid h-5 w-5 place-items-center rounded-full bg-white text-xs font-extrabold text-[#9a5a00]">{i + 1}</span>{t}</li>
          ))}
        </ol>
      </section>

      {!ready ? <div className="glass mt-2"><PermissionGate compact kind="mic" state={perm} onAllow={allow} /></div>
        : !srOk && <p className="glass mt-5 p-4 text-center font-bold text-sun">{ar ? "المتابعة المباشرة تحتاج متصفح Chrome." : "Live follow-along needs Google Chrome."}</p>}

      {/* Mushaf */}
      <section className="relative mt-2 rounded-[2rem] border-[6px] border-double border-sun/70 bg-[#1b0a52]/90 px-4 py-3 shadow-[0_10px_0_#0b022a,inset_0_0_60px_#7c3aed40] sm:px-8">
        {["top-2 start-2", "top-2 end-2", "bottom-2 start-2", "bottom-2 end-2"].map((c) => <Icon key={c} name="sparkle" className={`absolute ${c} h-6 w-6 text-sun/80`} />)}
        <div className="mx-auto mb-1 max-w-xs rounded-full border-2 border-sun/60 bg-gradient-to-r from-sun/10 via-sun/25 to-sun/10 text-center"><span className="quran text-2xl text-sun">سُورَةُ ٱلْفَاتِحَةِ</span></div>
        <div className="quran text-center text-[clamp(1.5rem,3.7vh,2.4rem)] leading-[2.35]" dir="rtl">
          {AYAT.map((ws, a) => {
            const r = results[a];
            return (
              <span key={a}>
                {ws.map((w) => {
                  if (w.end) return (
                    <button key={w.key} onClick={() => (r ? setSheet({ a }) : new Audio(audioUrl(`1:${a + 1}`)).play().catch(() => {}))} title={r ? (ar ? "تفاصيل الآية" : "Ayah details") : (ar ? "استمع للعفاسي" : "Listen (Alafasy)")}
                      className={`mx-1 inline-grid h-11 w-11 place-items-center rounded-full border-2 align-middle text-xl transition ${r ? (r.score >= 80 ? "border-mint bg-mint/25 text-mint" : r.score >= 55 ? "border-sun bg-sun/25 text-sun" : "border-pink bg-pink/25 text-pink") : "border-sun/60 text-sun"}`}>{w.plain}</button>
                  );
                  const i = WORDS.findIndex((x) => x.key === w.key), s = states[i], cur = live && (pos < 0 ? i === 0 : i === pos), passed = live && i < pos, mk = marks[i];
                  const inAyah = live && a === (pos < 0 ? 0 : WORDS[pos].a);
                  const cls = mk ? `${KIND_STYLE[mk.kind]} cursor-pointer hover:brightness-125` : cur ? "bg-sun/25 shadow-[0_0_0_2px_#ffc83d]" : s === "ok" ? "drop-shadow-[0_0_8px_#3ee0a180]" : passed ? "" : inAyah ? "bg-white/10" : live ? "opacity-45" : "";
                  const focus = line?.w === i || sheet?.w === i;
                  return <span key={w.key} onClick={mk ? () => setSheet({ w: i }) : undefined} className={`relative inline-block rounded-xl px-1 transition duration-300 ${cls} ${focus ? "ring-2 ring-white" : ""}`}>{w.segs.map((x, k) => <span key={k} className={x.c}>{x.t}</span>)}</span>;
                }).reduce<React.ReactNode[]>((acc, el, k) => (k ? [...acc, " ", el] : [el]), [])}{" "}
              </span>
            );
          })}
        </div>
        <div className="mt-1 flex flex-wrap justify-center gap-1.5 text-xs font-bold">
          {LEGEND.map((x) => <span key={x.c} className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5"><span className={`${x.c} text-lg`}>●</span>{ar ? x.ar : x.en}</span>)}
          {(Object.keys(KIND) as MarkKind[]).map((k) => <span key={k} className={`rounded-full bg-white/10 px-2.5 py-0.5 ${KIND_STYLE[k].replace(/bg-\S+/, "")} underline-offset-4`}>{KIND[k]}</span>)}
        </div>
      </section>

      {/* Per-ayah corrections */}
      {!live && reached.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div ref={reviewRef} className="hero scroll-mt-24 p-5 sm:col-span-2" style={{ ["--h" as string]: "#7c3aed", ["--lip" as string]: "#3b1a8f" }}>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex gap-1">{[1, 2, 3].map((k) => <Icon key={k} name="star" className={`h-10 w-10 ${celebrate && k <= celebrate.stars ? "pop text-sun drop-shadow-[0_3px_0_#b8860b]" : "text-white/25"}`} />)}</div>
              <div className="flex-1">
                <h2 className="text-2xl font-extrabold">{ar ? "مراجعتك" : "Your review"}{refining ? <span className="bob ms-2 rounded-full bg-white/20 px-2 py-0.5 align-middle text-xs">{ar ? "🔬 جارٍ التدقيق…" : "🔬 Refining…"}</span> : reached.some((r) => r.refined) && <span className="ms-2 rounded-full bg-mint px-2 py-0.5 align-middle text-xs text-night" title={ar ? "أُعيد قياس كل آية من تسجيلك الكامل" : "Every ayah re-measured from your full recording"}>{ar ? "🔬 مُدقّق" : "🔬 Refined"}</span>}</h2>
                <p className="text-sm font-bold text-white/80">{celebrate ? `${ar ? "النتيجة" : "Score"} ${celebrate.score}% · ${reached.length}/7 ${ar ? "آيات" : "ayat"} · +${celebrate.stars * 10 + 5} XP` : ""}</p>
              </div>
              <button onClick={start} className="btn btn-sun"><Icon name="mic" className="h-5 w-5" />{ar ? "اقرأ مرة أخرى" : "Recite again"}</button>
            </div>
            <p className="mt-3 text-sm font-bold">{Object.keys(marks).length ? (ar ? `الكلمات الملوّنة في المصحف أعلاه فيها ملاحظة، اضغطها للتفاصيل. وتحت كل آية: قارن قراءتك بالعفاسي.` : `Words underlined in the mushaf above need attention. Tap them for details. Under each ayah you can compare your recitation with Alafasy.`) : (ar ? "لا أخطاء في الكلمات، ما شاء الله! قارن قراءتك بالعفاسي تحت كل آية." : "No word mistakes, ma sha Allah! Compare your recitation with Alafasy under each ayah.")}</p>
          </div>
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
          {line && (
            <button onClick={() => line.w !== undefined ? setSheet({ w: line.w }) : line.a !== undefined ? setSheet({ a: line.a }) : setLine(null)} key={line.text}
              className={`pop mx-auto mb-2 flex w-full max-w-3xl items-center gap-3 rounded-2xl p-3 text-start font-bold shadow-[0_5px_0_rgba(0,0,0,.3)] ${line.ok ? "bg-mint text-night" : "bg-white text-night"}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${line.ok ? "bg-night text-mint" : "bg-pink text-white"}`}><Icon name={line.ok ? "check" : "x"} className="h-4 w-4" /></span>
              <span className="flex-1">{line.text}</span>{line.w !== undefined && <span className="text-sm text-[#7c3aed]">{ar ? "التفاصيل ←" : "Details →"}</span>}
            </button>
          )}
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
      {sheet && (() => {
        const w = sheet.w !== undefined ? WORDS[sheet.w] : null, mk = sheet.w !== undefined ? marks[sheet.w] : null;
        const a = w ? w.a : sheet.a!, r = results[a];
        return (
          <div className="fixed inset-0 z-50 flex items-end bg-night/60" onClick={() => setSheet(null)}>
            <div onClick={(e) => e.stopPropagation()} className={`pop mx-auto w-full max-w-2xl rounded-t-[2rem] p-5 pb-8 text-night ${mk ? (mk.kind === "unclear" ? "bg-[#fff4d6]" : mk.kind === "madd" ? "bg-[#ffe6d5]" : "bg-[#ffe1ee]") : "bg-white"}`}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-lg font-extrabold">
                  <span className={`grid h-8 w-8 place-items-center rounded-full ${mk ? "bg-pink text-white" : "bg-night text-sun"}`}><Icon name={mk ? "x" : "book"} className="h-4 w-4" /></span>
                  {mk ? KIND[mk.kind][0].toUpperCase() + KIND[mk.kind].slice(1) : ar ? `الآية ${a + 1}` : `Ayah ${a + 1}`}
                </span>
                <span className="text-sm font-bold text-night/60">{ar ? `الآية ${a + 1}` : `Ayah ${a + 1}`}{r ? ` · ${r.score}%` : ""}</span>
              </div>
              {w && mk && (
                <>
                  <div className="quran my-2 text-center text-6xl leading-[1.8]" dir="rtl">{w.segs.map((x, k) => <span key={k} className={x.c} style={{ filter: "brightness(.75)" }}>{x.t}</span>)}</div>
                  <p className="text-lg font-bold">{mk.text}</p>
                </>
              )}
              {!w && r && (
                <ul className="mt-3 grid gap-2">{r.checks.map((c) => (
                  <li key={c.label} className="flex gap-2"><span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md ${c.ok ? "bg-mint" : c.warn ? "bg-sun" : "bg-pink text-white"}`}><Icon name={c.ok ? "check" : "x"} className="h-4 w-4" /></span><span><b>{c.label}:</b> {c.detail}</span></li>
                ))}</ul>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {w && <button onClick={() => playAlafasyWord(w.a, IDX[w.a].indexOf(sheet.w!))} className="btn btn-sun"><Icon name="play" className="h-5 w-5" />{ar ? "اسمعها من العفاسي" : "Hear Alafasy say it"}</button>}
                {!w && <button onClick={() => new Audio(ALAFASY[a].url).play().catch(() => {})} className="btn btn-sun"><Icon name="play" className="h-5 w-5" />{ar ? "اسمع الآية" : "Hear the ayah"}</button>}
                <button onClick={() => setSheet(null)} className="btn flex-1 bg-night text-white">{ar ? "فهمت" : "Got it"}</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

type SpeechRec = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number; start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};
