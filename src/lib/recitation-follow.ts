/**
 * Live follow-along and āyah cutting for the recorder, kept free of React and the browser
 * so the exact code the app runs can be replayed against captured Deepgram sessions.
 *
 * The tracker is the reader's original word-by-word design (step to the next heard word,
 * resync on a run of several agreeing words), matching through the Uthmani-aware spelling
 * keys of recitation-alignment. Pass it the mushaf words as written (text_uthmani), not a
 * normalized copy: normalizing first drops the hamzat al-waṣl (ٱ) and the dagger alif, and
 * then الرحمن, الكتاب, العالمين never match what the recogniser writes.
 */
import { heardKey, recitationKeys } from "@/lib/recitation-alignment";
import type { TranscriptWord } from "@/lib/recitation-alignment";

export interface Segment {
  start: number;
  end: number;
}
/** A (seconds, word index) sample: when the reciter reached that word. */
export interface TimelinePoint {
  t: number;
  w: number;
}
export interface Pause {
  mid: number;
  len: number;
}

/** How far ahead two agreeing heard words may move the tracker. */
const NEAR = 12;
/** How far ahead three agreeing words may resync it. */
const FAR = 25;
/** How far back a repeat may take it (about three or four āyāt). */
const BACK = 60;

/** One expected word's accepted spellings, plus the folded form for the near-miss check. */
interface Expected {
  keys: Set<string>;
  folded: string[];
}

function expectedOf(word: string): Expected {
  const keys = new Set(recitationKeys(word));
  return { keys, folded: [...keys] };
}

/**
 * Same word? Exact on any accepted spelling; for longer words a recogniser's near miss
 * (الملكه for الملك, تباركا for تبارك) also counts, as it did in the original tracker.
 * Short particles (من, في, لا) must match exactly so they never resync the tracker.
 */
function same(expected: Expected, heard: string): boolean {
  if (!heard) return false;
  if (expected.keys.has(heard)) return true;
  if (heard.length < 4) return false;
  return expected.folded.some((key) => key.length >= 4 && (key.includes(heard) || heard.includes(key)));
}

/** Edit distance, stopping early once it exceeds `max`. */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/**
 * Close enough to be the word the reciter is due to say next: the recogniser often
 * garbles a letter of a long word (رجوم for رجوما, وجعلنه for وجعلناه). Only
 * ever asked about the very next word, where the passage itself vouches for it.
 */
function likely(expected: Expected, heard: string): boolean {
  if (same(expected, heard)) return true;
  if (heard.length < 4) return false;
  return expected.folded.some((key) => key.length >= 5 && within(key, heard, 1));
}

/** Is `heard` the two expected words written together? */
function joined(a: Expected, b: Expected, heard: string): boolean {
  for (const x of a.folded)
    if (x.length >= 2 && heard.startsWith(x) && same(b, heard.slice(x.length))) return true;
  return false;
}

export class Follower {
  private expected: Expected[];
  /** The last word the reciter was heard on (-1 before lock-on). */
  position = -1;
  /** The first word locked onto: where the recited range starts. */
  first = -1;
  /** The furthest word reached. */
  last = -1;

  /**
   * `rewind` lets the tracker follow a reciter who goes back to repeat an āyah or phrase,
   * as learners do. The live highlight wants that; cutting a take into āyāt doesn't.
   */
  /**
   * `hint`: the word the reciter is expected to start at (the āyah on screen).
   * `ayahStarts`: each āyah's first word, so restarting an āyah is followed at once.
   */
  constructor(
    words: string[],
    private readonly options: { rewind?: boolean; hint?: number; ayahStarts?: number[] } = {},
  ) {
    this.expected = words.map(expectedOf);
  }

  /** Heard words since the tracker last moved: a long run means it may have lost the reciter. */
  private stale = 0;
  /** The words of earlier utterances, most recent last (for finding a lost reciter). */
  private past: string[] = [];

  /**
   * How well the heard words fit the passage ending at word p, in order but allowing for
   * words the recogniser dropped or added in between: the number of words that line up.
   */
  private fit(p: number, seq: string[]): number {
    let j = seq.length - 1,
      q = p,
      n = 0;
    while (j >= 0 && q >= 0 && p - q <= 16) {
      if (same(this.expected[q], seq[j])) {
        n++;
        j--;
        q--;
      } else if (j > 0 && same(this.expected[q], seq[j - 1])) j--; // an added word
      else if (q > 0 && same(this.expected[q - 1], seq[j])) q--; // a dropped word
      else {
        j--;
        q--;
      }
    }
    return n;
  }

  /** Find a lost reciter: the one place the last ten heard words clearly fit best. */
  private relocate(seq: string[], ptr: number): number {
    const last = seq[seq.length - 1];
    let at = -1,
      top = 0,
      second = 0;
    for (let p = 0; p < this.expected.length; p++) {
      if (!same(this.expected[p], last)) continue;
      const n = this.fit(p, seq);
      if (n > top) {
        second = top;
        top = n;
        at = p;
      } else if (n > second) second = n;
    }
    return top >= 4 && top - second >= 2 && at !== ptr ? at : -1;
  }

  /** Where the heard words fit best in the whole passage: the closest to `near` among equals. */
  private best(tail: string[], near: number): { at: number; score: number; ties: number } {
    let at = -1,
      score = 0,
      ties = 0;
    for (let p = 0; p < this.expected.length; p++) {
      const s = this.run(p, tail);
      if (s > score) {
        score = s;
        at = p;
        ties = 1;
      } else if (s === score && s > 0) {
        ties++;
        if (Math.abs(p - near) < Math.abs(at - near)) at = p;
      }
    }
    return { at, score, ties };
  }

  get length() {
    return this.expected.length;
  }

  /** Consecutive heard words that line up ending at expected word p. */
  private run(p: number, tail: string[]): number {
    let n = 0;
    while (n < tail.length && p - n >= 0 && same(this.expected[p - n], tail[tail.length - 1 - n])) n++;
    return n;
  }

  /** The recogniser's current utterance as last walked through. */
  private walked: string[] = [];

  /**
   * Feed one recogniser message. Deepgram resends the whole utterance so far with every
   * interim update, so only the words not seen yet are walked; each heard word moves the
   * tracker at most once (a repeated phrase like الرحمن الرحيم can't skip ahead). `final`
   * ends the utterance: the next message starts a new one.
   * Returns the new position when the reciter moved (forward, or back with `rewind`), or -1.
   */
  hear(transcript: string, final = false): number {
    const said = transcript.split(/\s+/).map(heardKey).filter((w) => w.length > 1);
    this.recent = (i: number) => [...this.past, ...said.slice(0, i + 1)].slice(-10);
    // Interim results revise their last words as more audio arrives (ايك → ايكم): walk from
    // the first word that is new or changed, so a corrected word still moves the tracker.
    let from = 0;
    while (from < said.length && from < this.walked.length && said[from] === this.walked[from]) from++;
    let moved = -1;
    for (let i = from; i < said.length; i++) {
      // A word walked before (now corrected) may still move the tracker on, but never back
      // or far away: that was the reciter's past, not something new.
      const at = this.step(said.slice(Math.max(0, i - 4), i + 1), i, i < this.walked.length);
      if (at >= 0) moved = at;
    }
    this.walked = final ? [] : said;
    if (final) this.past = [...this.past, ...said].slice(-10);
    return moved;
  }

  /** One newly heard word (the last of `tail`, with up to four words before it). */
  private recent: (i: number) => string[] = () => [];

  private step(tail: string[], index = 0, revisit = false): number {
    if (!this.expected.length) return -1;
    const ptr = this.position;
    let target = -1;
    if (ptr < 0) {
      // Not locked on. Common phrases (يا أيها الذين, وما أدراك) recur all through a surah,
      // so two agreeing words lock on only where they're unambiguous or close to where the
      // reciter is expected to start (the āyah on screen); otherwise wait for more words.
      const hint = this.options.hint ?? 0;
      const { at, score, ties } = this.best(tail, hint);
      if (score >= 3 && (ties === 1 || Math.abs(at - hint) <= 60)) target = at;
      else if (score >= 2 && (ties === 1 || Math.abs(at - hint) <= 30)) target = at;
      else if (score >= 1 && at <= 2 && hint <= 2) target = at;
      else if (score >= 4) target = at;
    } else {
      const last = tail[tail.length - 1];
      const prev = tail[tail.length - 2];
      // 1) Two words written as one (عليهمولا, وعليسمعهم): the next two words, joined. Checked
      //    first, since the joined word also contains the next word on its own.
      if (ptr + 2 < this.expected.length && last.length >= 5 && joined(this.expected[ptr + 1], this.expected[ptr + 2], last))
        target = ptr + 2;
      // 1b) The very next word, allowing for a garbled letter.
      else if (ptr + 1 < this.expected.length && likely(this.expected[ptr + 1], last)) target = ptr + 1;
      // 2) One word dropped by the recogniser: we heard the current word, then the one after next.
      else if (ptr + 2 < this.expected.length && prev && same(this.expected[ptr], prev) && same(this.expected[ptr + 2], last))
        target = ptr + 2;
      // The word the tracker is on, heard again (a corrected interim word, or the reciter
      // repeating it): never a reason to move on to a later copy of the phrase.
      else if (same(this.expected[ptr], last)) target = -1;
      else {
        // 3) Further ahead only on a run of agreeing words (a lone word could be any repeat).
        let best = -1,
          score = 0;
        for (let p = ptr + 1; p <= Math.min(this.expected.length - 1, ptr + FAR); p++) {
          const s = this.run(p, tail);
          if (s > score) {
            score = s;
            best = p;
          }
        }
        if (best > ptr && (score >= 3 || (score >= 2 && best - ptr <= NEAR))) target = best;
        // 3b) A noisy stretch: the recent words fit just ahead in order, with gaps.
        else if (last.length >= 3) {
          const seq = this.recent(index);
          let at = -1,
            top = 0,
            second = 0;
          for (let p = ptr + 1; p <= Math.min(this.expected.length - 1, ptr + NEAR); p++) {
            if (!same(this.expected[p], last)) continue;
            const n = this.fit(p, seq);
            if (n > top) {
              second = top;
              top = n;
              at = p;
            } else if (n > second) second = n;
          }
          if (top >= 3 && top > second) target = at;
        }
        // 4) A word the recogniser lost: the word after next, heard on its own. Only a
        //    distinctive word found nowhere else nearby, behind or ahead, so a repeat (the
        //    reciter saying عليهم again) can never be read as a step forward.
        else if (last.length >= 4 && ptr + 2 < this.expected.length && same(this.expected[ptr + 2], last)) {
          let elsewhere = false;
          for (let p = Math.max(0, ptr - 6); p <= Math.min(this.expected.length - 1, ptr + FAR); p++)
            if (p !== ptr + 2 && same(this.expected[p], last)) elsewhere = true;
          if (!elsewhere) target = ptr + 2;
        }
      }
    }
    if (target < 0 && ptr >= 0 && !revisit && this.stale >= 4) {
      // Lost: the reciter has gone on for a while without matching here (a page turned, an
      // āyah skipped, a wrong lock, a noisy stretch). The last ten heard words, matched in
      // order with gaps for dropped or added words, find them if they fit one place clearly.
      const at = this.relocate(this.recent(index), ptr);
      if (at >= 0 && (at > ptr || this.options.rewind)) {
        this.position = at;
        this.stale = 0;
        this.last = Math.max(this.last, at);
        return at;
      }
    }
    if (target < 0 && ptr >= 0 && !revisit && this.options.rewind && this.options.ayahStarts && tail.length >= 2) {
      // Restarting an āyah (the commonest repeat): its first two words are enough.
      for (const start of this.options.ayahStarts) {
        if (start > ptr) break;
        if (start + 1 < ptr && ptr - start <= BACK && this.run(start + 1, tail) >= 2 && this.run(ptr, tail) < 2) {
          // Only the current āyah or the one before it.
          const next = this.options.ayahStarts.find((a) => a > start) ?? Infinity;
          const after = this.options.ayahStarts.find((a) => a > next) ?? Infinity;
          if (ptr < after) {
            this.position = start + 1;
            this.stale = 0;
            return start + 1;
          }
        }
      }
    }
    if (target < 0 && ptr >= 0 && !revisit && this.options.rewind) {
      // Back over a repeat: three agreeing words behind, and the heard words must fit there
      // better than where the tracker is (so a refrain like فبأي ءالاء ربكما تكذبان, which
      // recurs, never pulls it back while the reciter is saying it here).
      const here = this.run(ptr, tail);
      let best = -1,
        score = 0;
      for (let p = ptr - 2; p >= Math.max(0, ptr - BACK); p--) {
        const s = this.run(p, tail);
        if (s > score) {
          score = s;
          best = p;
        }
      }
      if (best >= 0 && score >= 3 && score > here) {
        this.position = best;
        this.stale = 0;
        return best;
      }
    }
    if (target <= ptr) {
      this.stale++;
      return -1;
    }
    this.stale = 0;
    this.position = target;
    if (this.first < 0) this.first = target;
    this.last = Math.max(this.last, target);
    return target;
  }
}

/** The verse index a flat word index falls in (the largest offset that is ≤ w). */
export function verseOfWord(w: number, offsets: number[]): number {
  let vi = 0;
  for (let i = 0; i < offsets.length; i++) {
    if (w >= offsets[i]) vi = i;
    else break;
  }
  return vi;
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Mid-times (s) of clear silences (≥ minGap) inside a recording, from its samples. */
export function findPauses(data: Float32Array, sampleRate: number, duration: number, minGap: number): Pause[] {
  const winSize = Math.max(1, Math.floor(sampleRate * 0.03));
  const winDur = winSize / sampleRate;
  const energies: number[] = [];
  for (let i = 0; i + winSize <= data.length; i += winSize) {
    let s = 0;
    for (let j = i; j < i + winSize; j++) s += data[j] * data[j];
    energies.push(Math.sqrt(s / winSize));
  }
  let maxE = 0;
  for (const e of energies) if (e > maxE) maxE = e;
  if (!maxE) return [];
  const thresh = maxE * 0.08;
  const gaps: Pause[] = [];
  let runStart = -1;
  for (let i = 0; i <= energies.length; i++) {
    const silent = i < energies.length && energies[i] < thresh;
    if (silent) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      const start = runStart * winDur;
      const end = i * winDur;
      if (end - start >= minGap && start > 0.15 && end < duration - 0.15) gaps.push({ mid: (start + end) / 2, len: end - start });
      runStart = -1;
    }
  }
  return gaps;
}

/**
 * The recording time (s) at which word `w` was reached, interpolated from the timeline.
 * Before lock-on it extrapolates backward at the early pace, so a short opening āyah
 * (الٓمٓ) still gets a boundary.
 */
export function timeAtWord(w: number, tl: TimelinePoint[], duration: number): number {
  if (!tl.length) return 0;
  if (w <= tl[0].w) {
    if (tl.length >= 2 && tl[1].w > tl[0].w) {
      const pace = (tl[1].t - tl[0].t) / (tl[1].w - tl[0].w);
      return Math.max(0, tl[0].t - (tl[0].w - w) * pace);
    }
    return Math.max(0, tl[0].t);
  }
  for (let i = 1; i < tl.length; i++) {
    if (tl[i].w >= w) {
      const a = tl[i - 1];
      const b = tl[i];
      const frac = b.w === a.w ? 1 : (w - a.w) / (b.w - a.w);
      return Math.min(duration, a.t + frac * (b.t - a.t));
    }
  }
  return duration;
}

/**
 * Where each recited word starts, from the recogniser's own word timestamps: the final
 * words are walked through a fresh tracker, so a word is placed only where the passage
 * really continues. This has none of the live transcript's delay.
 */
export function timelineFromWords(
  words: string[],
  heard: TranscriptWord[],
  hint?: number,
): { timeline: TimelinePoint[]; first: number; last: number } {
  const follower = new Follower(words, { hint });
  const timeline: TimelinePoint[] = [];
  const said: string[] = [];
  for (const word of heard) {
    said.push(word.word);
    // One growing utterance: each call walks only the word just added.
    const at = follower.hear(said.join(" "));
    if (at >= 0) timeline.push({ t: word.start, w: at });
  }
  return { timeline, first: follower.first, last: follower.last };
}

/**
 * Cuts a take into one segment per āyah (empty for āyāt that weren't recited), from the
 * tracker's timeline and the recording's real pauses. `lag` is how far the timeline runs
 * behind the voice: measured from the pauses when the timeline came from the live
 * transcript (`lag: "measure"`), 0 when it came from word timestamps.
 * Returns null when nothing was tracked (the caller falls back to silence alone).
 */
export function segmentsFromTimeline({
  duration,
  offsets,
  timeline,
  first,
  last,
  pauses,
  lag: lagMode,
}: {
  duration: number;
  offsets: number[];
  timeline: TimelinePoint[];
  first: number;
  last: number;
  pauses: Pause[];
  lag: "measure" | number;
}): Segment[] | null {
  if (first < 0 || !offsets.length) return null;
  const segs: Segment[] = offsets.map(() => ({ start: 0, end: 0 }));
  const precise = lagMode !== "measure";
  const lastV = verseOfWord(Math.max(first, last), offsets);
  // The live tracker locks on a few words late; word timestamps don't, so they keep the real start.
  let firstV = precise ? verseOfWord(first, offsets) : first <= 12 ? 0 : verseOfWord(Math.max(0, first - 6), offsets);
  // A one- or two-word opening āyah of letters (الٓمٓ, يسٓ, حمٓ) is rarely transcribed: when
  // the first word heard opens the next āyah and the reciter spoke before it, it was recited.
  if (precise && firstV > 0 && first === offsets[firstV] && (timeline[0]?.t ?? 0) >= 1.5) {
    const size = offsets[firstV] - offsets[firstV - 1];
    if (size <= 2) firstV--;
  }
  if (lastV <= firstV) {
    segs[firstV] = { start: 0, end: duration };
    return segs;
  }
  const nInternal = lastV - firstV;
  const lockWord = timeline.length ? timeline[0].w : 0;
  const approxes: number[] = [];
  for (let k = 1; k <= nInternal; k++) approxes.push(timeAtWord(offsets[firstV + k], timeline, duration));

  let lag = 0;
  if (lagMode === "measure") {
    // A well-tracked boundary sits just after a real pause: (estimate − that pause) is the lag.
    const samples: number[] = [];
    for (const approx of approxes) {
      let bestPause = -1,
        bestLen = 0;
      for (const p of pauses)
        if (p.mid >= approx - 2.0 && p.mid <= approx + 0.4 && p.len > bestLen) {
          bestLen = p.len;
          bestPause = p.mid;
        }
      if (bestPause >= 0) samples.push(approx - bestPause);
    }
    lag = samples.length ? median(samples) : 0.8;
  } else lag = lagMode;

  const COLD_BIAS = 0.6;
  const cuts: number[] = [];
  let prev = 0;
  for (let k = 0; k < nInternal; k++) {
    const boundaryWord = offsets[firstV + 1 + k];
    const cold = !precise && boundaryWord < lockWord;
    const target = approxes[k] - lag - (cold ? COLD_BIAS : 0);
    let cut = target;
    if (precise) {
      // The āyah starts at its first word: cut in the pause just before it.
      let best = -1;
      for (const p of pauses) if (p.mid > prev + 0.05 && p.mid <= target + 0.1 && p.mid >= target - 1.5) best = p.mid;
      if (best >= 0) cut = best;
    } else {
      let bestD = 0.6;
      for (const p of pauses) {
        if (p.mid <= prev + 0.05) continue;
        const d = Math.abs(p.mid - target);
        if (d < bestD) {
          bestD = d;
          cut = p.mid;
        }
      }
    }
    cut = Math.min(duration - 0.02, Math.max(prev + 0.05, cut));
    cuts.push(cut);
    prev = cut;
  }
  const times = [...cuts, duration];
  let s0 = 0;
  for (let j = 0; j < times.length; j++) {
    segs[firstV + j] = { start: s0, end: times[j] };
    s0 = times[j];
  }
  return segs;
}
