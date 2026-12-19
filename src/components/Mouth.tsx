"use client";
// A modelled front-view mouth (lips, opening, teeth, tongue) that animates from relaxed to a target shape,
// with arrows showing which way to move. Used to teach each makhraj shape clearly.
import { useEffect, useState } from "react";
import type { Shape } from "@/data/lessons";

type P = { w: number; uh: number; lh: number; wi: number; ot: number; ob: number; tt: number; tb: number; tg: number; fa: number };
const REST: P = { w: 46, uh: 9, lh: 12, wi: 40, ot: 0.6, ob: 0.6, tt: 0, tb: 0, tg: 0, fa: 0 };
const SHAPES: Record<Shape, P> = {
  open: { w: 40, uh: 8, lh: 10, wi: 31, ot: 13, ob: 27, tt: 7, tb: 4, tg: 0.7, fa: 0 },
  round: { w: 23, uh: 12, lh: 13, wi: 9, ot: 8, ob: 9, tt: 0, tb: 0, tg: 0.25, fa: 0 },
  ishmam: { w: 24, uh: 12, lh: 13, wi: 6, ot: 3.5, ob: 3.5, tt: 0, tb: 0, tg: 0, fa: 0 },
  spread: { w: 57, uh: 7, lh: 9, wi: 50, ot: 4.5, ob: 6, tt: 6, tb: 5, tg: 0, fa: 0 },
  close: { w: 45, uh: 10.5, lh: 12.5, wi: 40, ot: 0, ob: 0, tt: 0, tb: 0, tg: 0, fa: 0 },
  fa: { w: 45, uh: 9, lh: 9, wi: 27, ot: 3, ob: 1.5, tt: 0, tb: 0, tg: 0, fa: 1 },
};
const lerp = (a: P, b: P, t: number) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k as keyof P] + (b[k as keyof P] - a[k as keyof P]) * t])) as P;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const cx = 100, cy = 78;

/** One step of a demo sequence: a shape (or relaxed lips) held for `ms`, with an optional caption. */
/** Demos play this many times slower than the timings in the data, so a child can follow each step. */
const SLOW = 2.5;
export type MouthFrame = { s: Shape | "rest"; ms: number; cap?: string; voice?: boolean };
const PS = (s: Shape | "rest") => (s === "rest" ? REST : SHAPES[s]);

export default function Mouth({ shape, animate = true, className = "w-48", live, frames }: { shape: Shape; animate?: boolean; className?: string; live?: number; frames?: MouthFrame[] }) {
  const [t, setT] = useState(animate ? 0 : 1);
  const [fr, setFr] = useState({ i: 0, k: 1 });
  useEffect(() => {
    if (!frames?.length) return;
    let raf = 0; const t0 = performance.now(); const total = frames.reduce((x, f) => x + f.ms, 0);
    const loop = (now: number) => {
      let c = ((now - t0) / SLOW) % total, i = 0;
      while (c >= frames[i].ms) { c -= frames[i].ms; i++; }
      setFr({ i, k: ease(Math.min(1, c / Math.min(260, frames[i].ms * 0.5))) });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [frames]);
  useEffect(() => {
    if (!animate) { setT(1); return; }
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => {
      const c = ((now - t0) / 3200) % 1; // rest → move → hold → back
      setT(c < 0.15 ? 0 : c < 0.4 ? ease((c - 0.15) / 0.25) : c < 0.8 ? 1 : 1 - ease((c - 0.8) / 0.2));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [animate, shape]);
  const cur = frames?.[fr.i], prev = frames?.[(fr.i - 1 + (frames?.length ?? 1)) % (frames?.length ?? 1)];
  const k = cur ? fr.k : live ?? t;
  const cs: Shape | "rest" = cur ? cur.s : shape;
  const p = cur && prev ? lerp(PS(prev.s), PS(cur.s), k) : lerp(REST, SHAPES[shape], k);
  const L = cx - p.w, R = cx + p.w;
  const top = cy - p.ot, bot = cy + p.ob;
  // outer contour: upper lip with cupid's bow, then lower lip
  const upperTop = `M${L} ${cy} C${L + p.w * 0.38} ${cy - p.uh - p.ot * 0.9} ${cx - p.w * 0.36} ${top - p.uh - 2} ${cx - p.w * 0.17} ${top - p.uh - 1} Q${cx} ${top - p.uh + 5} ${cx + p.w * 0.17} ${top - p.uh - 1} C${cx + p.w * 0.36} ${top - p.uh - 2} ${R - p.w * 0.38} ${cy - p.uh - p.ot * 0.9} ${R} ${cy}`;
  const lowerBot = `C${R - p.w * 0.25} ${bot + p.lh + 4} ${L + p.w * 0.25} ${bot + p.lh + 4} ${L} ${cy}Z`;
  const lipLine = `M${L} ${cy} C${L + p.w * 0.4} ${cy - p.ot * 0.5 - 1} ${R - p.w * 0.4} ${cy - p.ot * 0.5 - 1} ${R} ${cy} C${R - p.w * 0.4} ${cy + p.ob * 0.5 + 1} ${L + p.w * 0.4} ${cy + p.ob * 0.5 + 1} ${L} ${cy}`;
  const wi = p.wi, e = 0.56;
  const opening = `M${cx - wi} ${cy} C${cx - wi} ${cy - p.ot * e} ${cx - wi * e} ${top} ${cx} ${top} C${cx + wi * e} ${top} ${cx + wi} ${cy - p.ot * e} ${cx + wi} ${cy} C${cx + wi} ${cy + p.ob * e} ${cx + wi * e} ${bot} ${cx} ${bot} C${cx - wi * e} ${bot} ${cx - wi} ${cy + p.ob * e} ${cx - wi} ${cy}Z`;
  const open = p.ot + p.ob > 1.5;
  const arrowsOn = k > 0.85;
  const svg = (
    <svg viewBox="0 0 200 160" className={className} role="img" aria-label={`Mouth shape: ${shape}`}>
      <defs>
        <radialGradient id="skin" cx="50%" cy="40%" r="70%"><stop offset="0" stopColor="#f8d4b4" /><stop offset="1" stopColor="#e2a985" /></radialGradient>
        <linearGradient id="lipU" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c9506a" /><stop offset="1" stopColor="#e0697f" /></linearGradient>
        <linearGradient id="lipL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8788d" /><stop offset="1" stopColor="#c24a62" /></linearGradient>
        <radialGradient id="inside" cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="#5a1626" /><stop offset="1" stopColor="#24050d" /></radialGradient>
        <clipPath id="openClip"><path d={opening} /></clipPath>
      </defs>
      <rect x="6" y="6" width="188" height="148" rx="44" fill="url(#skin)" />
      <ellipse cx="100" cy="14" rx="30" ry="12" fill="#c98a6c" opacity=".35" />
      <path d={`M93 22 Q95 ${top - p.uh - 8} 92 ${top - p.uh - 1} M107 22 Q105 ${top - p.uh - 8} 108 ${top - p.uh - 1}`} stroke="#c98a6c" strokeWidth="2" fill="none" opacity=".45" />
      <ellipse cx="100" cy="148" rx="34" ry="10" fill="#c98a6c" opacity=".25" />
      {/* lips */}
      <path d={`${upperTop} ${lowerBot}`} fill="url(#lipL)" />
      <path d={`${upperTop} C${R - p.w * 0.4} ${cy - p.ot * 0.5 + 2} ${L + p.w * 0.4} ${cy - p.ot * 0.5 + 2} ${L} ${cy}Z`} fill="url(#lipU)" />
      <ellipse cx={cx} cy={bot + p.lh * 0.45} rx={p.w * 0.42} ry={Math.max(1.5, p.lh * 0.22)} fill="#fff" opacity=".28" />
      {open ? (
        <>
          <path d={opening} fill="url(#inside)" />
          <g clipPath="url(#openClip)">
            {p.tg > 0.05 && <ellipse cx={cx} cy={bot + 6 - p.tg * 8} rx={wi * 0.8} ry={10 * p.tg + 4} fill="#e3788a" />}
            {p.tt > 0.5 && <rect x={cx - wi} y={top - 2} width={wi * 2} height={p.tt + 2} rx="3" fill="#fbfaf5" />}
            {p.tb > 0.5 && <rect x={cx - wi} y={bot - p.tb} width={wi * 2} height={p.tb + 2} rx="3" fill="#ecebe4" />}
            {p.tt > 0.5 && [-0.5, 0, 0.5].map((f) => <line key={f} x1={cx + wi * f} y1={top} x2={cx + wi * f} y2={top + p.tt} stroke="#ddd8cc" strokeWidth="0.8" />)}
          </g>
          <path d={opening} fill="none" stroke="#7d2236" strokeWidth="1.5" />
        </>
      ) : (
        <path d={lipLine} fill="none" stroke="#7d2236" strokeWidth="2.2" strokeLinecap="round" />
      )}
      {p.fa > 0.05 && (
        <g opacity={p.fa}>
          <rect x={cx - 17} y={cy - 3} width="34" height="9" rx="2.5" fill="#fbfaf5" stroke="#ddd8cc" strokeWidth=".8" />
          {[-8.5, 0, 8.5].map((d) => <line key={d} x1={cx + d} y1={cy - 3} x2={cx + d} y2={cy + 6} stroke="#ddd8cc" strokeWidth=".8" />)}
          <path d={`M${cx - 20} ${cy + 7} Q${cx} ${cy + 10} ${cx + 20} ${cy + 7}`} stroke="#9e3a50" strokeWidth="1.4" fill="none" opacity=".6" />
        </g>
      )}
      {/* movement arrows */}
      <g opacity={arrowsOn ? 1 : 0} style={{ transition: "opacity .25s" }} stroke="#B8902F" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {cs === "open" && <path d="M100 126 v20 m-8 -8 l8 8 l8 -8" />}
        {(cs === "round" || cs === "ishmam") && <><path d="M30 78 h22 m-8 -8 l8 8 l-8 8" /><path d="M170 78 h-22 m8 -8 l-8 8 l8 8" /></>}
        {cs === "spread" && <><path d="M36 78 h-22 m8 -8 l-8 8 l8 8" /><path d="M164 78 h22 m-8 -8 l8 8 l-8 8" /></>}
        {cs === "close" && <><path d="M100 34 v16 m-7 -7 l7 7 l7 -7" /><path d="M100 124 v-16 m-7 7 l7 -7 l7 7" /></>}
        {cs === "fa" && <path d="M128 112 q12 -14 -6 -26 m2 9 l-2 -9 l9 1" />}
      </g>
      {cs === "ishmam" && arrowsOn && (
        <g transform="translate(150 118)"><circle r="16" fill="#FBF8F1" /><path d="M-8 -4 h5 l6 -6 v20 l-6 -6 h-5z" fill="#fff" /><path d="M6 -6 l8 12 M14 -6 l-8 12" stroke="#B4442F" strokeWidth="3" strokeLinecap="round" /></g>
      )}
    </svg>
  );
  if (!cur) return svg;
  return (
    <div className="grid justify-items-center">
      {svg}
      <div className={`mt-1 flex min-h-9 items-center gap-2 rounded-full px-4 py-1 text-lg font-semibold transition ${cur.voice ? "bg-sun text-night" : cur.s === "rest" ? "bg-white/10 text-lilac" : "bg-[#E7EDE8] text-[#1E4636]"}`}>
        <span className="text-xs">{cur.voice ? "🔊" : cur.s === "rest" ? "" : "🤫"}</span><span className="quran-ish">{cur.cap ?? ""}</span>
      </div>
      <div className="mt-2 flex w-full max-w-xs gap-1">{frames!.map((f, i) => <span key={i} className={`h-1.5 rounded-full ${i === fr.i ? "bg-sun" : "bg-white/20"}`} style={{ flexGrow: f.ms }} />)}</div>
    </div>
  );
}
