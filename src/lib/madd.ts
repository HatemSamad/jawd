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
  const steady = frames.map((f, i) => i > 0 && voiced[i] && f.zcr < 0.17 && Math.abs(c[i] - c[i - 1]) / Math.max(c[i], 1) < 0.16 && Math.abs(r[i] - r[i - 1]) / Math.max(r[i], 1e-4) < 0.28);
  const runs: Run[] = [];
  for (let i = 0; i < n; i++) {
    if (!steady[i]) continue;
    let j = i, gap = 0;
    while (j + 1 < n && (steady[j + 1] || (gap < 3 && voiced[j + 1]))) { j++; gap = steady[j] ? 0 : gap + 1; }
    let e = j - gap;
    // trim a nasal tail: tone drops well below the vowel's own tone
    const head = c.slice(i, i + Math.max(2, Math.floor((e - i) / 2)));
    const vowelTone = median(head);
    while (e > i + 2 && c[e] < vowelTone * 0.72) e--;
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
export function maddCounts(frames: Frame[], noise: number, shortSyl: number, longVowels: number, prevUnits: number[]) {
  const { runs, voicedSec, first, last } = vowelRuns(frames, noise);
  const endRun = [...runs].reverse().find((x) => x.end >= last - 30 && x.sec >= 0.12) ?? null;
  const others = runs.filter((x) => x !== endRun);
  const inner = others.reduce<Run | null>((m, x) => (!m || x.sec > m.sec ? x : m), null);
  const cut = first + Math.floor((last - first) * 0.4);
  const firstRun = runs.filter((x) => x.start <= cut).reduce<Run | null>((m, x) => (!m || x.sec > m.sec ? x : m), null);
  // the reciter's harakah: voiced time outside the long vowels, per short syllable
  const longSec = (endRun?.sec ?? 0) + (longVowels > 1 && inner ? inner.sec : 0);
  const here = (voicedSec - longSec) / Math.max(3, shortSyl - longVowels);
  const units = [...prevUnits, Math.min(0.55, Math.max(0.17, here))];
  const unit = median(units);
  return {
    unit, here,
    endCounts: endRun ? endRun.sec / unit : 0,
    innerCounts: inner ? inner.sec / unit : 0,
    firstCounts: firstRun ? firstRun.sec / unit : 0,
  };
}
