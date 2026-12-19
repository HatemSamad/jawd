import { normalizeArabic } from "@/lib/arabic";

/** Recognition confidence is provider evidence, never a tajweed accuracy score. */
export const MIN_RECITATION_CONFIDENCE = 0.6;
/**
 * A recognised word that IS the expected word counts from this lower confidence: a stretched
 * madd or a learner's accent lowers the recogniser's certainty without changing the word. A
 * word that matches nothing still needs MIN_RECITATION_CONFIDENCE before it counts as said.
 */
export const MIN_MATCH_CONFIDENCE = 0.4;
/** A rule verdict marks a word to practise only when the reviewer is this sure. */
export const MIN_RULE_MISS_CONFIDENCE = 0.75;
export const MAX_RECITATION_WORDS = 800;
/** Most word/rule pairs one request may ask the rules layer to judge. */
export const MAX_EXPECTED_RULES = 200;
export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
}
export interface Transcript {
  transcript: string;
  confidence: number;
  words: TranscriptWord[];
}
export interface ExpectedRule {
  wordIndex: number;
  ruleId: string;
}
export interface WordRuleVerdict extends ExpectedRule {
  ok: boolean;
  confidence: number;
  note: string;
}
export interface AlignedWord {
  text: string;
  index: number;
  status: "matched" | "unheard";
  heard: TranscriptWord | null;
  /**
   * Counted as recited without a transcript of its own: a short word (إِنَّآ, لَا, مِنْ…) the
   * recogniser dropped between two heard neighbours, with nothing else said in its place.
   */
  assumed?: boolean;
}
export interface RecitationAlignment {
  words: AlignedWord[];
  /** Words said inside the passage that are not in it (an added or different word). */
  extraWords: TranscriptWord[];
  /** Reference words said again (a restart or repeat): noted, not a miss outside Legendary. */
  repeatedWords: TranscriptWord[];
  complete: boolean;
  clear: boolean;
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const unit = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
export const normalizeRecitationWord = (text: string) =>
  normalizeArabic(text.replace(/ٱ/g, "ا").replace(/ـ/g, ""));

/*
 * Uthmani-aware comparison keys.
 *
 * Mushaf spelling and the plain spelling a recogniser writes often differ in
 * ways that are not recitation differences at all: الْكِتَٰبُ is heard as الكتاب,
 * ٱلصَّلَوٰةَ as الصلاة, يَٰٓأَيُّهَا as "يا ايها", ءَادَمَ as آدم. Each reference word
 * therefore gets a small set of spellings (the dagger alif written or dropped,
 * a waw or ya that carries it read as alif) and runs of alif or ya fold into
 * one. Letters are never otherwise loosened, so يعلمون and تعلمون stay
 * different words: a real slip is still a slip.
 */
const DAGGER = "\u0670";
const MAX_KEY_VARIANTS = 8;
const fold = (text: string) =>
  normalizeRecitationWord(text).replace(/\s+/g, "").replace(/ا+/g, "ا").replace(/ي+/g, "ي");

/** Every spelling a recogniser may legitimately write for one reference word. */
export function recitationKeys(word: string): string[] {
  const base = word
    .replace(/ـ/g, "")
    .replace(/ٱ/g, "ا")
    // A bare waw carrying the dagger alif is read as alif (صلوٰة, زكوٰة); a waw with
    // its own vowel stays a consonant (سمٰوٰت). Alif maqsura simply keeps its letter.
    .replace(/و\u0670/g, "ا")
    .replace(/ى\u0670/g, "ى");
  const parts = base.split(DAGGER);
  const slots = parts.length - 1;
  const spellings = new Set<string>();
  if (slots <= 3) {
    for (let mask = 0; mask < 1 << slots; mask++)
      spellings.add(
        parts.reduce(
          (text, part, i) => (i === 0 ? part : text + (mask & (1 << (i - 1)) ? "ا" : "") + part),
          "",
        ),
      );
  } else {
    spellings.add(parts.join(""));
    spellings.add(parts.join("ا"));
  }
  const keys = new Set<string>();
  for (const spelling of spellings) {
    const key = fold(spelling);
    if (key) keys.add(key);
    if (keys.size >= MAX_KEY_VARIANTS) break;
  }
  return [...keys];
}

/** The single comparison key for a recognised word. */
export const heardKey = (word: string) => fold(word);

/** Up to `max` distinct reference words, in reading order, to bias the recogniser toward. */
export function recitationKeyterms(words: string[], max = 40, maxChars = 600): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  let chars = 0;
  for (const word of words) {
    const key = heardKey(word);
    if (key.length < 3 || seen.has(key)) continue;
    // Plain letters, the long vowel written out: how the word sounds, not how the mushaf draws it.
    const term = word
      .replace(/ـ/g, "")
      .replace(/ٱ/g, "ا")
      .replace(/و\u0670/g, "ا")
      .replace(/ى\u0670/g, "ى")
      .replace(/\u0670/g, "ا")
      .replace(/[^\u0621-\u064A]/g, "");
    if (!term || chars + term.length > maxChars) continue;
    seen.add(key);
    terms.push(term);
    chars += term.length;
    if (terms.length >= max) break;
  }
  return terms;
}

/** Preserve the source text; normalization is used only in the comparison table. */
export function referenceWords(text: string): string[] {
  return (text.match(/\S+/gu) ?? []).filter(
    (word) => !!normalizeRecitationWord(word),
  );
}

/** Validate the alternative object shared by Deepgram live and batch responses. */
export function parseTranscript(raw: unknown): Transcript {
  const source = record(raw);
  const words: TranscriptWord[] = [];
  for (const value of Array.isArray(source.words)
    ? source.words.slice(0, MAX_RECITATION_WORDS)
    : []) {
    const w = record(value);
    if (
      typeof w.word !== "string" ||
      !w.word.trim() ||
      w.word.length > 120 ||
      !unit(w.confidence)
    )
      continue;
    if (
      typeof w.start !== "number" ||
      typeof w.end !== "number" ||
      !Number.isFinite(w.start) ||
      !Number.isFinite(w.end) ||
      w.start < 0 ||
      w.end < w.start ||
      w.end > 3600
    )
      continue;
    words.push({
      word: w.word,
      confidence: unit(source.confidence)
        ? Math.min(source.confidence, w.confidence)
        : w.confidence,
      start: w.start,
      end: w.end,
    });
  }
  return {
    transcript:
      typeof source.transcript === "string"
        ? source.transcript.slice(0, 12_000)
        : words.map((w) => w.word).join(" "),
    confidence: unit(source.confidence)
      ? source.confidence
      : words.length
        ? words.reduce((n, w) => n + w.confidence, 0) / words.length
        : 0,
    words,
  };
}

/**
 * Ordered longest-common-subsequence matching prevents skips or repeats shifting
 * the ayah. Besides one-to-one matches it accepts a reference word the
 * recogniser split in two (يٰٓأيها heard as "يا ايها") and two short reference
 * words it ran together, always in order and always on Uthmani-aware keys.
 */
export function alignRecitation(
  text: string,
  transcript: TranscriptWord[],
): RecitationAlignment {
  const source = referenceWords(text).slice(0, MAX_RECITATION_WORDS);
  const heard = transcript.slice(0, MAX_RECITATION_WORDS);
  const n = source.length;
  const h = heard.length;
  const expected = source.map((word) => new Set(recitationKeys(word)));
  const recognized = heard.map((w) =>
    w.confidence >= MIN_MATCH_CONFIDENCE ? heardKey(w.word) : "",
  );
  const refold = (key: string) => key.replace(/ا+/g, "ا").replace(/ي+/g, "ي");
  // Built once, so the table stays O(n·h) set lookups even for a whole surah.
  const heardPairs = recognized.map((key, j) =>
    key && recognized[j + 1] ? refold(key + recognized[j + 1]) : "",
  );
  const sourcePairs = expected.map((keys, i) => {
    const pairs = new Set<string>();
    if (i + 1 < n)
      for (const a of keys) for (const b of expected[i + 1]) pairs.add(refold(a + b));
    return pairs;
  });
  // A reference word heard as two recognised words.
  const split = (i: number, j: number) =>
    !!heardPairs[j] && expected[i].has(heardPairs[j]);
  // Two reference words heard as one recognised word.
  const joined = (i: number, j: number) =>
    !!recognized[j] && sourcePairs[i].has(recognized[j]);
  const one = (i: number, j: number) =>
    !!recognized[j] && expected[i].has(recognized[j]);
  const table = Array.from({ length: n + 2 }, () => new Uint16Array(h + 2));
  for (let i = n - 1; i >= 0; i--)
    for (let j = h - 1; j >= 0; j--) {
      let best = Math.max(table[i + 1][j], table[i][j + 1]);
      if (one(i, j)) best = Math.max(best, 1 + table[i + 1][j + 1]);
      if (split(i, j)) best = Math.max(best, 1 + table[i + 1][j + 2]);
      if (joined(i, j)) best = Math.max(best, 2 + table[i + 2][j + 1]);
      table[i][j] = best;
    }
  const words: AlignedWord[] = source.map((text, index) => ({
    text,
    index,
    status: "unheard",
    heard: null,
  }));
  // heard index → the reference word it was matched to (in reading order)
  const refOfHeard = new Map<number, number>();
  let i = 0,
    j = 0;
  while (i < n && j < h) {
    const value = table[i][j];
    if (one(i, j) && value === 1 + table[i + 1][j + 1]) {
      words[i] = { ...words[i], status: "matched", heard: heard[j] };
      refOfHeard.set(j, i);
      i++;
      j++;
    } else if (joined(i, j) && value === 2 + table[i + 2][j + 1]) {
      words[i] = { ...words[i], status: "matched", heard: heard[j] };
      words[i + 1] = { ...words[i + 1], status: "matched", heard: heard[j] };
      refOfHeard.set(j, i + 1);
      i += 2;
      j++;
    } else if (split(i, j) && value === 1 + table[i + 1][j + 2]) {
      const [a, b] = [heard[j], heard[j + 1]];
      words[i] = {
        ...words[i],
        status: "matched",
        heard: {
          word: `${a.word} ${b.word}`,
          start: a.start,
          end: b.end,
          confidence: Math.min(a.confidence, b.confidence),
        },
      };
      refOfHeard.set(j, i);
      refOfHeard.set(j + 1, i);
      i++;
      j += 2;
    } else if (table[i + 1][j] > table[i][j + 1]) i++;
    else j++;
  }

  /*
   * What else was heard. Only words said INSIDE the passage matter: anything before its first
   * matched word or after its last (starting from the āyah's beginning, carrying on past the
   * passage, a cough read as a word) is not part of this recitation. Inside it, a word that
   * belongs to the passage is a repeat or restart; a confident word that does not is an added
   * word — unless it stands where a reference word went unheard, which already counts that
   * slip once (a substitution is one miss, not two).
   */
  const matchedHeard = [...refOfHeard.keys()].sort((a, b) => a - b);
  const firstHeard = matchedHeard[0] ?? Infinity;
  const lastHeard = matchedHeard.at(-1) ?? -Infinity;
  const passageKeys = new Set(expected.flatMap((keys) => [...keys]));
  const refBefore = (k: number) => {
    for (let x = k - 1; x >= 0; x--) if (refOfHeard.has(x)) return refOfHeard.get(x)!;
    return -1;
  };
  const refAfter = (k: number) => {
    for (let x = k + 1; x < h; x++) if (refOfHeard.has(x)) return refOfHeard.get(x)!;
    return n;
  };
  const gapUnheard = (k: number) => {
    for (let r = refBefore(k) + 1; r < refAfter(k); r++) if (words[r].status === "unheard") return true;
    return false;
  };
  const extraWords: TranscriptWord[] = [];
  const repeatedWords: TranscriptWord[] = [];
  const strayAt = new Set<number>(); // confident non-passage words, wherever they fall
  heard.forEach((w, k) => {
    if (refOfHeard.has(k) || w.confidence < MIN_RECITATION_CONFIDENCE) return;
    const key = recognized[k] || heardKey(w.word);
    if (passageKeys.has(key)) {
      if (k > firstHeard && k < lastHeard) repeatedWords.push(w);
      return;
    }
    strayAt.add(k);
    if (k > firstHeard && k < lastHeard && !gapUnheard(k)) extraWords.push(w);
  });

  /*
   * The recogniser drops short words — إِنَّآ in إِنَّآ أَعْطَيْنَٰكَ, held for its madd and
   * ghunnah, came back as nothing at all from a master reciter. Such a word counts as said when
   * both neighbours were heard and nothing else was said in its place; at most one in four
   * words, and never for a take that matched fewer than two words of its own.
   */
  const heardMatches = words.filter((w) => w.status === "matched").length;
  const budget = Math.max(1, Math.floor(n / 4));
  let assumedCount = 0;
  const shortWord = (r: number) => Math.min(...[...expected[r]].map((key) => key.length)) <= 3;
  const heardIndexOf = (r: number) => {
    for (const [k, ref] of refOfHeard) if (ref === r) return k;
    return -1;
  };
  for (let r = 0; r < n && n >= 2 && heardMatches >= 2; r++) {
    if (words[r].status !== "unheard" || assumedCount >= budget || !shortWord(r)) continue;
    const prev = r > 0 ? words[r - 1] : null;
    const next = r < n - 1 ? words[r + 1] : null;
    if ((prev && (prev.status !== "matched" || prev.assumed)) || (next && (next.status !== "matched" || next.assumed))) continue;
    const from = prev ? heardIndexOf(r - 1) : -1;
    const to = next ? heardIndexOf(r + 1) : h;
    let replaced = false;
    for (const k of strayAt) if (k > from && k < to) replaced = true;
    if (replaced) continue;
    words[r] = { ...words[r], status: "matched", heard: null, assumed: true };
    assumedCount++;
  }

  // Clear when the recogniser was sure overall, or when it still found most of the passage.
  const confident =
    heard.length > 0 &&
    heard.reduce((sum, w) => sum + w.confidence, 0) / heard.length >= MIN_RECITATION_CONFIDENCE;
  const clear = heard.length > 0 && (confident || (heardMatches > 0 && heardMatches * 2 >= n));
  return {
    words,
    extraWords,
    repeatedWords,
    clear,
    complete:
      clear &&
      words.length > 0 &&
      words.every((w) => w.status === "matched") &&
      !extraWords.length,
  };
}

/** Only requested word/rule pairs with a bounded, qualified confidence can affect review. */
export function parseRuleVerdicts(
  raw: unknown,
  expected: ExpectedRule[],
): WordRuleVerdict[] {
  if (!Array.isArray(raw)) return [];
  const requested = new Set(expected.map((r) => `${r.wordIndex}:${r.ruleId}`));
  const seen = new Set<string>();
  const result: WordRuleVerdict[] = [];
  for (const value of raw.slice(0, 400)) {
    const v = record(value);
    const key = `${v.wordIndex}:${v.ruleId}`;
    if (
      !requested.has(key) ||
      seen.has(key) ||
      typeof v.wordIndex !== "number" ||
      typeof v.ruleId !== "string"
    )
      continue;
    if (
      typeof v.ok !== "boolean" ||
      !unit(v.confidence) ||
      v.confidence < MIN_RECITATION_CONFIDENCE ||
      typeof v.note !== "string"
    )
      continue;
    seen.add(key);
    result.push({
      wordIndex: v.wordIndex,
      ruleId: v.ruleId,
      ok: v.ok,
      confidence: v.confidence,
      note: v.note.replace(/[\u0000-\u001f]/g, " ").slice(0, 280),
    });
  }
  return result;
}

/** C6: a verdict, a failure word or a score never reaches the learner; callers fall back to the guide tip. */
const DISRESPECTFUL_NOTE =
  /wrong|incorrect|fail|[\d٠-٩]+\s*[%٪]|×|خطأ|خاطئ|غلط|فشل/i;
export function respectfulNote(note: string | undefined): string | undefined {
  const text = note?.trim();
  return text && !DISRESPECTFUL_NOTE.test(text) ? text : undefined;
}

export interface RecitationPolicy {
  experimental?: boolean;
  strictness?: "target" | "all";
  ruleId?: string;
  band?: number;
  legendary?: boolean;
  attempts?: number;
  expectedRules?: ExpectedRule[];
  /** The step's own listening check (waqf pauses, madd length), when it could tell. */
  stepCheck?: StepCheck | null;
}

/** What a step's own listening check found: whether it holds, and a sentence on what it heard. */
export interface StepCheck {
  ok: boolean;
  note: string;
}

export function recitationOutcome(
  alignment: RecitationAlignment,
  verdicts: WordRuleVerdict[],
  policy: RecitationPolicy = {},
) {
  const checks = policy.experimental
    ? verdicts.filter(
        (v) =>
          v.confidence >= MIN_RECITATION_CONFIDENCE &&
          alignment.words[v.wordIndex]?.status === "matched" &&
          (policy.legendary ||
            policy.strictness === "all" ||
            !policy.ruleId ||
            v.ruleId === policy.ruleId),
      )
    : [];
  // Only a confident "not yet" marks a rule to practise; an unsure reviewer is no evidence.
  const ruleMisses = checks.filter((v) => !v.ok && v.confidence >= MIN_RULE_MISS_CONFIDENCE).length;
  const unheard = alignment.clear
    ? alignment.words.filter((w) => w.status === "unheard").length +
      alignment.extraWords.length +
      (policy.legendary ? alignment.repeatedWords.length : 0)
    : 0;
  // A step's own listening check (where you paused, how long you held the madd) is one more.
  const stepMisses = policy.stepCheck?.ok === false ? 1 : 0;
  const misses = unheard + ruleMisses + stepMisses;
  const exhausted = (policy.attempts ?? 0) >= 3;
  const required = (policy.expectedRules ?? []).filter(
    (r) =>
      policy.legendary ||
      policy.strictness === "all" ||
      !policy.ruleId ||
      r.ruleId === policy.ruleId,
  );
  const verified = required.every((r) =>
    checks.some(
      (v) => v.wordIndex === r.wordIndex && v.ruleId === r.ruleId && v.ok,
    ),
  );
  // Outside Legendary a rule the reviewer could not confirm stays pending, never a fail:
  // judging a madd's length or a ghunnah from audio is exactly where it is least sure.
  const rulesPass =
    (policy.band ?? 3) <= 2 || !policy.experimental || ruleMisses === 0;
  // Without the opt-in rules layer nothing can verify a rule, so Legendary asks for
  // complete, clear, in-order recognition and the caller shows the pending copy.
  const passed =
    alignment.clear &&
    (policy.legendary
      ? alignment.complete &&
        misses === 0 &&
        (verified || !policy.experimental)
      : (alignment.complete && rulesPass && !stepMisses) || exhausted);
  const grade =
    !alignment.clear || !alignment.words.some((w) => w.status === "matched")
      ? "unclear"
      : unheard
        ? "again"
        : ruleMisses + stepMisses >= 2
          ? "practice"
          : ruleMisses + stepMisses === 1
            ? "polish"
            : "beautiful";
  return { passed, misses, exhausted, grade } as const;
}
