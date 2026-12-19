// Tiny synthesized sound effects (no audio files): a rising chime for success, a soft low tone for "not yet",
// a bright ping per star and a tick for counters. Quiet by design; never plays over Qur'an audio.
let ctx: AudioContext | null = null;
function ac() {
  if (typeof window === "undefined") return null;
  try { ctx = ctx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { return null; }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}
function tone(freq: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.12) {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  correct() { tone(660, 0, 0.18, "triangle"); tone(990, 0.1, 0.28, "triangle"); },
  almost() { tone(520, 0, 0.16, "triangle"); tone(620, 0.12, 0.22, "triangle", 0.09); },
  wrong() { tone(220, 0, 0.22, "sine", 0.1); tone(180, 0.12, 0.26, "sine", 0.08); },
  star(i: number) { tone(784 * Math.pow(1.26, i), 0, 0.22, "triangle", 0.1); },
  tick() { tone(1200, 0, 0.04, "square", 0.025); },
};

/** Levels passed in a row with 2+ stars (resets on a weaker try), like Mimo's "6 in a row". */
export function bumpRow(stars: number): number {
  if (typeof localStorage === "undefined") return 0;
  const n = stars >= 2 ? (+(localStorage.getItem("jawd-row") ?? 0) || 0) + 1 : 0;
  localStorage.setItem("jawd-row", String(n));
  return n;
}
