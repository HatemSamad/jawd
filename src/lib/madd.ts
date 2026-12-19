/**
 * Madd measurement for the live Al-Fatiha teacher.
 *
 * Two ideas make it reliable across reciters:
 * 1. Counts are relative to the reciter's OWN harakah length, learned from how long their short
 *    syllables take (voiced time outside the long vowels / number of short syllables), not a fixed
 *    number of seconds. A slow, calm reciter's 2 counts are longer than a fast one's.
 * 2. A held vowel is a run of frames whose loudness AND tone (spectral centroid) stay steady, with
 *    short wobbles tolerated. The nasal hum of a final م / ن (ٱلرَّحِيمِ, نَسْتَعِينُ) has a much
 *    darker tone, so it is trimmed off instead of being counted as part of the madd.
 */
import { FRAME_MS, type Frame } from "@/lib/audio";

export type Run = { start: number; end: number; sec: number };

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

export function vowelRuns(frames: Frame[], noise: number) {
  const n = frames.length, thr = Math.max(noise * 2.5, 0.01);
  const voiced = frames.map((f) => f.rms > thr);
  const sm = (k: "rms" | "centroid") => frames.map((_, i) => avg(frames.slice(Math.max(0, i - 1), Math.min(n, i + 2)).map((f) => f[k])));
  const r = sm("rms"), c = sm("centroid");
  // With pitch/flux (live mic): a held vowel keeps its pitch and its spectrum. Without them: tone + loudness only.
  const hasPitch = frames.some((f) => (f.pitch ?? 0) > 0);
  const fluxes = frames.filter((f, i) => voiced[i] && f.flux !== undefined).map((f) => f.flux!);
  const fluxThr = Math.max(0.08, median(fluxes) * 0.85);
  const pitchSteady = (i: number) => {
    const a = frames[i].pitch ?? 0, b = frames[i - 1].pitch ?? 0;
    return a > 0 && b > 0 && Math.abs(a - b) / a < 0.07;
  };
  const steady = frames.map((f, i) => {
    if (i === 0 || !voiced[i] || f.zcr > 0.17) return false;
    const toneOk = Math.abs(c[i] - c[i - 1]) / Math.max(c[i], 1) < 0.16 && Math.abs(r[i] - r[i - 1]) / Math.max(r[i], 1e-4) < 0.28;
    if (!hasPitch) return toneOk;
    return pitchSteady(i) && ((f.flux ?? 0) < fluxThr || toneOk);
  });
  const runs: Run[] = [];
  for (let i = 0; i < n; i++) {
    if (!steady[i]) continue;
    let j = i, gap = 0;
    while (j + 1 < n && (steady[j + 1] || (gap < 3 && voiced[j + 1]))) { j++; gap = steady[j] ? 0 : gap + 1; }
    let e = j - gap;
    // trim a nasal tail: tone drops well below the vowel's own tone
    const head = c.slice(i, i + Math.max(2, Math.floor((e - i) / 2)));
    const vowelTone = median(head), vowelRms = median(r.slice(i, i + Math.max(2, Math.floor((e - i) / 2))));
    // a nasal murmur (م / ن) is darker and quieter than the vowel before it
    while (e > i + 2 && (c[e] < vowelTone * 0.72 || r[e] < vowelRms * 0.45)) e--;
    if (e - i + 1 >= 4) runs.push({ start: i, end: e, sec: ((e - i + 1) * FRAME_MS) / 1000 });
    i = j;
  }
  const first = voiced.indexOf(true), last = voiced.lastIndexOf(true);
  return { runs, voicedSec: (voiced.filter(Boolean).length * FRAME_MS) / 1000, first, last };
}

/**
 * Madd lengths of one ayah in counts.
 * `shortSyl` = short syllables in the ayah (harakat), `longVowels` = how many madd vowels it has
 * (they are excluded from the pace estimate), `prevUnits` = harakah lengths learned from earlier ayat.
 */
export function maddCounts(frames: Frame[], noise: number, shortSyl: number, longVowels: number, prevUnits: number[], prior?: number) {
  const { runs, voicedSec, first, last } = vowelRuns(frames, noise);
  // A held vowel often wobbles for a moment (breath, pitch flicker) and shows up as two runs: join pieces under 160 ms apart.
  const joinGap = 8;
  const joined = (list: Run[]) => list.reduce<Run[]>((acc, x) => {
    const prev = acc[acc.length - 1];
    if (prev && x.start - prev.end <= joinGap) acc[acc.length - 1] = { start: prev.start, end: x.end, sec: ((x.end - prev.start + 1) * FRAME_MS) / 1000 };
    else acc.push({ ...x });
    return acc;
  }, []);
  const merged = joined(runs);
  // the stop and the inner madds use the runs as measured; joining pieces is only for the long necessary madd (see late)
  const endRun = [...runs].reverse().find((x) => x.end >= last - 30 && x.sec >= 0.12) ?? null;
  const others = runs.filter((x) => x !== endRun);
  const othersJoined = merged.filter((x) => !endRun || x.end < endRun.start);
  const inner = others.reduce<Run | null>((m, x) => (!m || x.sec > m.sec ? x : m), null);
  const late = othersJoined.filter((x) => x.start >= first + (last - first) * 0.45).reduce<Run | null>((m, x) => (!m || x.sec > m.sec ? x : m), null);
  const cut = first + Math.floor((last - first) * 0.4);
  // the first word's madd (مَٰلِكِ): a vowel that starts within ~0.6 s of the ayah's first sound
  const firstRun = runs.filter((x) => x.start <= Math.min(cut, first + 30)).reduce<Run | null>((m, x) => (!m || x.sec > m.sec ? x : m), null); // unmerged: the short natural madd must not swallow the next syllable
  // the reciter's harakah: voiced time outside the long vowels, per short syllable
  const longSec = (endRun?.sec ?? 0) + (longVowels > 1 && inner ? inner.sec : 0);
  const here = (voicedSec - longSec) / Math.max(3, shortSyl - longVowels);
  const clamped = Math.min(0.5, Math.max(0.2, here)); // professional reciters: 0.28–0.45 s (data/fatiha-experts.json)
  // several ayat: their median; a single ayah: blend with what we learned before (or the chosen tempo)
  const unit = prevUnits.length ? median([...prevUnits, clamped]) : prior ? (prior + clamped) / 2 : clamped;
  return {
    unit, here,
    endCounts: endRun ? endRun.sec / unit : 0,
    innerCounts: inner ? inner.sec / unit : 0,
    /** longest held vowel in the second half of the ayah, before the stop (e.g. ٱلضَّآلِّينَ) */
    lateCounts: late ? late.sec / unit : 0,
    firstCounts: firstRun ? firstRun.sec / unit : 0,
    /** where the longest inner hold sits in the ayah, 0..1 (to name the word) */
    innerFrac: inner && last > first ? (inner.start - first) / (last - first) : -1,
  };
}

/** The learner's harakah length is remembered across sessions, so every page starts from their own pace. */
export const savedUnit = (): number | undefined => {
  if (typeof localStorage === "undefined") return undefined;
  const v = parseFloat(localStorage.getItem("jawd-unit") ?? "");
  return v >= 0.2 && v <= 0.5 ? v : undefined;
};
export const saveUnit = (u: number) => { if (u >= 0.2 && u <= 0.5) try { localStorage.setItem("jawd-unit", u.toFixed(3)); } catch {} };
