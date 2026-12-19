/**
 * Ayah-level judge for the live Al-Fatiha teacher.
 *
 * Browser speech recognition drops and garbles words, so a word is never called "skipped"
 * just because the live tracker jumped over it. Instead, when an ayah ends, everything the
 * recogniser heard is aligned to that ayah's words in one go (semi-global alignment, fuzzy
 * Uthmani-aware matching, alternatives as a back-up), and the audio length decides between
 * "the recogniser missed it" (unclear) and "the reciter really left it out" (skipped).
 */
import { heardKey, recitationKeys } from "@/lib/recitation-alignment";

export type Verdict = "ok" | "unclear" | "skipped";

function lev(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** How alike an expected word (its accepted spellings) and a heard word are: 0..1. */
export function similarity(keys: string[], heard: string): number {
  if (!heard) return 0;
  let best = 0;
  for (const k of keys) {
    if (k === heard) return 1;
    // A leading و / ف / ال the recogniser added or dropped
    const strip = (s: string) => s.replace(/^(و|ف)/, "").replace(/^ال/, "");
    if (strip(k) === strip(heard) && strip(k).length >= 2) best = Math.max(best, 0.9);
    if (k.length >= 4 && heard.length >= 3 && (k.includes(heard) || heard.includes(k))) best = Math.max(best, 0.8);
    const d = lev(k, heard), L = Math.max(k.length, heard.length);
    if (L >= 4 && d <= 1) best = Math.max(best, 0.75);
    else if (L >= 6 && d <= 2) best = Math.max(best, 0.6);
    else if (L >= 3) best = Math.max(best, Math.max(0, 1 - d / L) * 0.55);
  }
  return best;
}

export const keysFor = (words: string[]) => words.map((w) => recitationKeys(w));
export const heardWords = (text: string) => text.split(/\s+/).map(heardKey).filter((w) => w.length > 1);

const MATCH = 0.6;

/**
 * Align one ayah (expected keys) against the heard word stream, starting near `from`.
 * Free start and end in the heard stream, so words of the ayah before or after don't count against it.
 * Returns, per expected word, the similarity of the heard word it lined up with (0 if none),
 * and the index just after the last heard word used.
 */
export function alignAyah(exp: string[][], heard: string[], from = 0): { sim: number[]; end: number } {
  // Two words the recogniser wrote as one (الحمدلله): split them back, keeping the original index.
  const H: string[] = [], at: number[] = [];
  heard.slice(from).forEach((w, k) => {
    for (let i = 0; i + 1 < exp.length; i++)
      for (const x of exp[i]) if (w.length > x.length && w.startsWith(x) && exp[i + 1].includes(w.slice(x.length))) { H.push(x, w.slice(x.length)); at.push(k, k); return; }
    H.push(w); at.push(k);
  });
  const n = exp.length, m = H.length;
  const GAP_E = 1, GAP_H = 0.6;
  const D: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const B: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0)); // 0 diag, 1 up (missing), 2 left (extra)
  const S: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) { D[i][0] = -i * GAP_E; B[i][0] = 1; }
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const s = similarity(exp[i - 1], H[j - 1]); S[i][j] = s;
      const diag = D[i - 1][j - 1] + (s >= MATCH ? 1 + s : -1);
      const up = D[i - 1][j] - GAP_E;
      const left = D[i][j - 1] - (i === n ? 0 : GAP_H); // trailing heard words are free
      if (diag >= up && diag >= left) { D[i][j] = diag; B[i][j] = 0; }
      else if (up >= left) { D[i][j] = up; B[i][j] = 1; }
      else { D[i][j] = left; B[i][j] = 2; }
    }
  let j = 0;
  for (let k = 0; k <= m; k++) if (D[n][k] > D[n][j]) j = k;
  // the last word actually used by the ayah
  let i = n, end = j;
  const sim = new Array(n).fill(0);
  while (i > 0) {
    if (j > 0 && B[i][j] === 0) { sim[i - 1] = S[i][j] >= MATCH ? S[i][j] : 0; i--; j--; }
    else if (j === 0 || B[i][j] === 1) i--;
    else j--;
  }
  // trailing heard words that belong to the next ayah are not consumed
  while (end > 0 && B[n][end] === 2) end--;
  return { sim, end: from + (end > 0 ? at[end - 1] + 1 : 0) };
}

/**
 * Final verdict per word. `alts` are other spellings the recogniser offered for the same audio.
 * `voicedSec` is how long the reciter actually spoke in this ayah, `expectSec` how long the
 * ayah takes at the reciter's own pace: a run of missing words with too little audio was
 * really left out; with enough audio it was said but not heard clearly.
 */
export function verdicts(exp: string[][], sim: number[], alts: Set<string>, voicedSec: number, expectSec: number, missingShare: (idx: number[]) => number): Verdict[] {
  const v: Verdict[] = sim.map((s, i) => (s >= MATCH || exp[i].some((k) => [...alts].some((a) => similarity([k], a) >= 0.75)) ? "ok" : "unclear"));
  // runs of non-ok words
  let i = 0;
  while (i < v.length) {
    if (v[i] === "ok") { i++; continue; }
    let k = i; while (k < v.length && v[k] !== "ok") k++;
    const run = Array.from({ length: k - i }, (_, x) => i + x);
    const short = voicedSec < expectSec * (1 - 0.6 * missingShare(run));
    if (run.length >= 2 && short) run.forEach((x) => (v[x] = "skipped"));
    else if (run.length === 1 && short && voicedSec < expectSec * 0.6) v[i] = "skipped";
    i = k;
  }
  return v;
}
