"use client";
// On-device recitation analysis: 20 ms frames of loudness (RMS), zero-crossing rate and spectral centroid.
import type { ReciteLevel } from "@/data/lessons";

// pitch: voice fundamental in Hz (0 = no clear pitch); flux: how much the spectrum changed since the last frame (0..1).
// A held vowel keeps the same pitch and spectrum; consonants and transitions break both.
export type Frame = { rms: number; zcr: number; centroid: number; pitch?: number; flux?: number };
export const FRAME_MS = 20;

/** Voice pitch by normalised autocorrelation (70–500 Hz) on a 2× decimated window. 0 when unvoiced. */
export function pitchOf(td: Float32Array, sampleRate: number): number {
  const n = td.length >> 1, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = (td[2 * i] + td[2 * i + 1]) / 2;
  const sr = sampleRate / 2, minLag = Math.floor(sr / 500), maxLag = Math.min(n - 64, Math.ceil(sr / 70));
  let e0 = 0; for (let i = 0; i < n; i++) e0 += x[i] * x[i];
  if (e0 < 1e-6) return 0;
  let best = 0, lagBest = 0;
  const corr = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let c = 0, e1 = 0, e2 = 0;
    for (let i = 0; i + lag < n; i++) { c += x[i] * x[i + lag]; e1 += x[i] * x[i]; e2 += x[i + lag] * x[i + lag]; }
    const r = c / Math.sqrt(e1 * e2 || 1); corr[lag] = r;
    if (r > best) { best = r; lagBest = lag; }
  }
  if (best < 0.6) return 0;
  // prefer the shortest lag that is nearly as strong (avoids octave errors)
  for (let lag = minLag; lag < lagBest; lag++) if (corr[lag] > best * 0.92 && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) { lagBest = lag; break; }
  return sr / lagBest;
}

/** Positive spectral change between two magnitude spectra (0–4 kHz), normalised to 0..1. */
export function fluxOf(prev: Float32Array, cur: Float32Array, hz: number): number {
  const top = Math.min(cur.length, Math.floor(4000 / hz));
  let up = 0, tot = 0;
  for (let i = 2; i < top; i++) { const d = cur[i] - prev[i]; if (d > 0) up += d; tot += cur[i]; }
  return tot ? Math.min(1, up / tot) : 0;
}

export async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  src.connect(analyser);
  const td = new Float32Array(analyser.fftSize);
  const fd = new Float32Array(analyser.frequencyBinCount);
  let mag = new Float32Array(analyser.frequencyBinCount), prevMag = new Float32Array(analyser.frequencyBinCount);
  const sample = (): Frame => {
    analyser.getFloatTimeDomainData(td);
    analyser.getFloatFrequencyData(fd);
    let s = 0, z = 0;
    for (let i = 0; i < td.length; i++) { s += td[i] * td[i]; if (i && (td[i] >= 0) !== (td[i - 1] >= 0)) z++; }
    let num = 0, den = 0;
    const hz = ctx.sampleRate / analyser.fftSize;
    [prevMag, mag] = [mag, prevMag];
    for (let i = 2; i < fd.length; i++) { const m = Math.pow(10, fd[i] / 20); mag[i] = m; num += m * i * hz; den += m; }
    const rms = Math.sqrt(s / td.length);
    return { rms, zcr: z / td.length, centroid: den ? num / den : 0, pitch: rms > 0.004 ? pitchOf(td, ctx.sampleRate) : 0, flux: fluxOf(prevMag, mag, hz) };
  };
  return { sample, stream, close: () => { stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
}

export type Metrics = {
  voicedSec: number;
  sustainSec: number; sustainCounts: number; sustainRange: [number, number];
  nasalSec: number; nasalCounts: number; nasalRange: [number, number];
  pauses: number; pauseList: number[];
  qalqalah: { detected: boolean; strength: number; burstMs: number };
  envelope: number[]; threshold: number;
  endSec: number; endCounts: number; durSec: number; longestPauseMs: number; innerCounts: number; firstCounts: number;
};

function longestRun(mask: boolean[], gap = 2): [number, number] {
  let best: [number, number] = [0, 0], start = -1, miss = 0;
  for (let i = 0; i <= mask.length; i++) {
    if (i < mask.length && mask[i]) { if (start < 0) start = i; miss = 0; }
    else if (start >= 0) {
      miss++;
      if (miss > gap || i === mask.length) {
        const end = i - miss + 1;
        if (end - start > best[1] - best[0]) best = [start, end];
        start = -1; miss = 0;
      }
    }
  }
  return best;
}

export function analyse(frames: Frame[], noise: number, unitSec: number): Metrics {
  const thr = Math.max(noise * 2.5, 0.01);
  const n = frames.length;
  const raw = frames.map((f) => f.rms > thr);
  const voiced = raw.slice();
  // fill tiny gaps (<80 ms) inside speech
  for (let i = 1; i < n; i++) if (!voiced[i]) { let j = i; while (j < n && !raw[j]) j++; if (j < n && j - i < 4 && voiced[i - 1]) for (let k = i; k < j; k++) voiced[k] = true; i = j; }
  const local = (i: number) => {
    const w = frames.slice(Math.max(0, i - 3), Math.min(n, i + 4)).map((f) => f.rms);
    const m = w.reduce((a, b) => a + b, 0) / w.length;
    const sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length);
    return m ? sd / m : 1;
  };
  const cv = frames.map((_, i) => local(i));
  const stable = frames.map((f, i) => raw[i] && cv[i] < 0.32 && f.zcr < 0.16);
  const cents = frames.filter((_, i) => raw[i]).map((f) => f.centroid).sort((a, b) => a - b);
  const medC = cents[Math.floor(cents.length / 2)] ?? 0;
  const nasal = frames.map((f, i) => raw[i] && cv[i] < 0.4 && f.centroid < medC * 0.78);

  const sR = longestRun(stable), nR = longestRun(nasal);
  const sec = ([a, b]: [number, number]) => ((b - a) * FRAME_MS) / 1000;

  // pauses between voiced segments (>= 350 ms), ignoring leading/trailing silence
  const first = voiced.indexOf(true), last = voiced.lastIndexOf(true);
  const pauseList: number[] = [];
  for (let i = first; i >= 0 && i <= last; i++) if (!voiced[i]) { let j = i; while (j <= last && !voiced[j]) j++; const ms = (j - i) * FRAME_MS; if (ms >= 350) pauseList.push(ms); i = j; }

  // qalqalah: at the very end, a dip followed by a short burst (40–260 ms)
  let qal = { detected: false, strength: 0, burstMs: 0 };
  const e = raw.lastIndexOf(true);
  if (e > 20) {
    let km = e - 2, m = Infinity;
    for (let k = e - 2; k >= Math.max(0, e - 14); k--) if (frames[k].rms < m) { m = frames[k].rms; km = k; }
    const burstPeak = Math.max(...frames.slice(km, e + 1).map((f) => f.rms));
    const before = Math.max(...frames.slice(Math.max(0, km - 25), Math.max(1, km - 2)).map((f) => f.rms));
    const strength = burstPeak / Math.max(m, 1e-4);
    const burstMs = (e - km) * FRAME_MS;
    qal = { detected: m < 0.6 * Math.min(burstPeak, before) && burstPeak > thr * 1.4 && burstMs >= 40 && burstMs <= 260, strength, burstMs };
  }

  // the held vowel at the very end (madd ʿāriḍ at a stop): the stable run that ends near the last voiced frame
  let endRun: [number, number] = [0, 0];
  if (last > 0) { let j = last; while (j > first && !stable[j] && last - j < 8) j--; let i = j; let miss = 0; while (i > first && (stable[i - 1] || (miss < 2 && raw[i - 1]))) { if (!stable[i - 1]) miss++; else miss = 0; i--; } endRun = [i, j + 1]; }
  const inner = stable.map((x, i) => x && i < endRun[0] - 3);
  const iR = longestRun(inner);
  const cut = first + Math.floor((last - first) * 0.35);
  const fR = longestRun(stable.map((x, i) => x && i >= first && i <= cut));
  const step = Math.max(1, Math.ceil(n / 120));
  const envelope: number[] = [];
  for (let i = 0; i < n; i += step) envelope.push(Math.max(...frames.slice(i, i + step).map((f) => f.rms)));

  return {
    voicedSec: (voiced.filter(Boolean).length * FRAME_MS) / 1000,
    sustainSec: sec(sR), sustainCounts: sec(sR) / unitSec, sustainRange: [sR[0] / step, sR[1] / step],
    nasalSec: sec(nR), nasalCounts: sec(nR) / unitSec, nasalRange: [nR[0] / step, nR[1] / step],
    pauses: pauseList.length, pauseList, qalqalah: qal, envelope, threshold: thr,
    endSec: sec(endRun), endCounts: sec(endRun) / unitSec,
    durSec: first >= 0 ? ((last - first + 1) * FRAME_MS) / 1000 : 0,
    longestPauseMs: pauseList.length ? Math.max(...pauseList) : 0,
    innerCounts: sec(iR) / unitSec, firstCounts: sec(fR) / unitSec,
  };
}

export function score(l: ReciteLevel, m: Metrics): number {
  if (m.voicedSec < 0.3) return 0;
  const near = (c: number) => Math.min(...(l.target ?? [2]).map((t) => Math.abs(c - t)));
  const byDiff = (d: number) => (d <= 0.75 ? 3 : d <= 1.5 ? 2 : 1);
  if (l.rule === "madd") return byDiff(near(m.sustainCounts));
  if (l.rule === "ghunnah") return byDiff(near(m.nasalCounts));
  if (l.rule === "qalqalah") return m.qalqalah.detected ? (m.qalqalah.strength > 2.5 ? 3 : 2) : 1;
  const d = Math.abs(m.pauses - (l.expectedPauses ?? 0));
  return d === 0 ? 3 : d === 1 ? 2 : 1;
}

// ---- word check (Web Speech API, Chrome) ----
const norm = (s: string) =>
  s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, "")
    .replace(/[ٱأإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").trim();

export function wordDiff(expected: string, heard: string) {
  const exp = expected.split(/\s+/).filter(Boolean);
  const h = norm(heard).split(/\s+/).filter(Boolean);
  const missed = exp.filter((w) => { const x = norm(w); return x.length > 1 && !h.some((y) => y === x || (x.length > 2 && (y.includes(x) || x.includes(y)) && y.length > 1)); });
  return { missed, heardWords: h.length };
}

type SR = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null };
export function speech(): { start(): void; stop(): Promise<string> } | null {
  const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  if (!C) return null;
  const r = new C();
  r.lang = "ar-SA"; r.continuous = true; r.interimResults = false;
  let text = "";
  r.onresult = (e) => { text = Array.from(e.results).map((x) => x[0].transcript).join(" "); };
  r.onerror = () => {};
  return {
    start: () => { try { r.start(); } catch {} },
    stop: () => new Promise((res) => { try { r.stop(); } catch {} setTimeout(() => res(text), 700); }),
  };
}

// Records one utterance: calibrates noise, waits for speech, stops after `silenceMs` of quiet (or maxMs).
export async function recordUtterance(opts: { onLevel?: (rms: number, speaking: boolean) => void; silenceMs?: number; maxMs?: number; signal?: { stop: boolean } } = {}) {
  const mic = await openMic();
  const frames: Frame[] = []; let noise = 0, nN = 0, started = false, quietFor = 0;
  const silenceMs = opts.silenceMs ?? 1300, maxMs = opts.maxMs ?? 25000;
  return new Promise<{ frames: Frame[]; noise: number }>((resolve) => {
    const t0 = performance.now();
    const iv = setInterval(() => {
      const f = mic.sample(), el = performance.now() - t0;
      if (el < 600) { noise += f.rms; nN++; opts.onLevel?.(f.rms, false); return; }
      const thr = Math.max((noise / Math.max(nN, 1)) * 2.5, 0.01);
      const loud = f.rms > thr;
      if (loud) { started = true; quietFor = 0; } else if (started) quietFor += FRAME_MS;
      if (started) frames.push(f);
      opts.onLevel?.(f.rms, started);
      if ((started && quietFor >= silenceMs) || el > maxMs || opts.signal?.stop) {
        clearInterval(iv); mic.close();
        resolve({ frames: frames.slice(0, Math.max(1, frames.length - Math.floor(quietFor / FRAME_MS) + 3)), noise: noise / Math.max(nN, 1) });
      }
    }, FRAME_MS);
  });
}

/** In-place radix-2 FFT (length must be a power of two). */
function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** The same 20 ms frames as the live mic, computed offline from a whole recording (for the precise second pass). */
export function framesFromSamples(data: Float32Array, sampleRate: number): Frame[] {
  const N = 2048, hop = Math.round((sampleRate * FRAME_MS) / 1000), hz = sampleRate / N, out: Frame[] = [];
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(N / 2), cur = new Float32Array(N / 2);
  for (let s0 = 0; s0 + N <= data.length; s0 += hop) {
    const td = data.subarray(s0, s0 + N);
    let s = 0, z = 0;
    for (let i = 0; i < N; i++) { s += td[i] * td[i]; if (i && (td[i] >= 0) !== (td[i - 1] >= 0)) z++; re[i] = td[i] * win[i]; im[i] = 0; }
    fft(re, im);
    [prev, cur] = [cur, prev];
    let num = 0, den = 0;
    for (let i = 2; i < N / 2; i++) { const m = Math.hypot(re[i], im[i]); cur[i] = m; num += m * i * hz; den += m; }
    const rms = Math.sqrt(s / N);
    out.push({ rms, zcr: z / N, centroid: den ? num / den : 0, pitch: rms > 0.004 ? pitchOf(td, sampleRate) : 0, flux: fluxOf(prev, cur, hz) });
  }
  return out;
}
