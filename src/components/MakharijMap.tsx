"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AREAS, MAKHARIJ, type Area } from "@/data/makharij";
import { useLang } from "@/lib/i18n";

type VB = [number, number, number, number];

const AREA_KEYS: Area[] = ["jawf", "halq", "lisan", "shafatan", "khayshum"];
const ALL: VB = [0, 0, 400, 400];
const ZOOM: Record<Area, VB> = {
  shafatan: [20, 170, 110, 110],
  lisan: [50, 150, 230, 130],
  halq: [220, 220, 120, 140],
  jawf: [100, 170, 160, 130],
  khayshum: [80, 90, 160, 110],
};
const LILAC = "#c9b8ff";
const GOLD = "#ffc83d";
const DURATION = 400;

const LABELS = {
  all: { en: "All", ar: "الكل" },
  reset: { en: "Reset view", ar: "إعادة العرض" },
  pickArea: { en: "Choose an area, or tap a point on the map.", ar: "اختر منطقة، أو اضغط على نقطة في الخريطة." },
  letters: { en: "Letters", ar: "الحروف" },
  area: { en: "Area", ar: "المنطقة" },
};

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export default function MakharijMap() {
  const { lang, t } = useLang();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  const [letter, setLetter] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<number | null>(null);
  const [vb, setVb] = useState<VB>(ALL);
  const vbRef = useRef<VB>(ALL);
  const rafRef = useRef<number | null>(null);

  const selected = MAKHARIJ.find((m) => m.id === selectedId) ?? null;
  const target: VB = selected
    ? [selected.x - 60, selected.y - 60, 120, 120]
    : area
      ? ZOOM[area]
      : ALL;
  const tKey = target.join(",");

  // Animate the viewBox toward the target.
  useEffect(() => {
    const to = tKey.split(",").map(Number) as VB;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      vbRef.current = to;
      rafRef.current = requestAnimationFrame(() => setVb(to));
      return;
    }
    const from = vbRef.current;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / DURATION);
      const e = ease(p);
      const cur = from.map((v, i) => v + (to[i] - v) * e) as VB;
      vbRef.current = cur;
      setVb(cur);
      if (p < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [tKey]);

  const resetView = useCallback(() => {
    setSelectedId(null);
    setArea(null);
    setLetter(null);
  }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") resetView();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resetView]);

  function chooseArea(a: Area | null) {
    setArea(a);
    setSelectedId(null);
    setLetter(null);
  }
  function choosePoint(id: number) {
    const m = MAKHARIJ.find((x) => x.id === id);
    if (m) setArea(m.area);
    setSelectedId(id);
    setLetter(null);
  }
  function onDotKey(e: KeyboardEvent<SVGGElement>, id: number) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choosePoint(id);
    }
  }

  const k = vb[2] / 400; // current zoom scale, keeps dots a sensible size
  const r = 12 * (0.35 + 0.65 * k);
  const sw = 3 * (0.35 + 0.65 * k);
  const listed = area ? MAKHARIJ.filter((m) => m.area === area) : [];
  const tiles = selected ? selected.letters.split(/\s+/).filter(Boolean) : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("makharij")}>
          <button
            type="button"
            aria-pressed={area === null}
            onClick={() => chooseArea(null)}
            className={`btn ${area === null ? "btn-sun" : "btn-glass"} min-h-[44px] px-4 text-sm`}
          >
            {LABELS.all[lang]}
          </button>
          {AREA_KEYS.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={area === a}
              onClick={() => chooseArea(area === a ? null : a)}
              className={`btn ${area === a ? "btn-sun" : "btn-glass"} min-h-[44px] gap-2 px-4 text-sm`}
            >
              <span className="h-3 w-3 rounded-full" style={{ background: AREAS[a].color, border: `1.5px solid ${LILAC}` }} />
              {AREAS[a].name[lang]}
            </button>
          ))}
        </div>

        <div className="glass p-2 md:p-4" dir="ltr">
          <svg
            viewBox={vb.map((v) => v.toFixed(2)).join(" ")}
            className="mx-auto block aspect-square w-full"
            role="group"
            aria-label={t("makharijTitle")}
          >
            <defs>
              <radialGradient id="mk-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0" stopColor={GOLD} stopOpacity="0.9" />
                <stop offset="1" stopColor={GOLD} stopOpacity="0" />
              </radialGradient>
            </defs>
            <g fill="none" stroke={LILAC} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
              {/* head profile, face looking left */}
              <path
                d="M200 40 C130 40 90 80 85 120 L58 165 Q50 175 62 180 L58 198 Q54 212 58 222 Q54 232 58 244 L62 268 Q75 296 120 308 L150 330 L150 400 L310 400 L312 300 Q345 230 340 150 C335 80 270 40 200 40 Z"
                fill="#ffffff0d"
              />
              {/* nasal cavity */}
              <path d="M92 150 Q150 108 250 128 Q262 150 240 172 Q160 182 100 178 Z" fill={AREAS.khayshum.color} fillOpacity="0.25" strokeWidth="2" />
              {/* mouth cavity and throat */}
              <path
                d="M64 222 L96 196 Q170 184 236 198 L262 240 L300 250 L304 380 L252 380 L250 300 Q226 262 170 256 L90 248 Z"
                fill="#00000030" strokeWidth="2"
              />
              {/* tongue */}
              <path
                d="M78 236 Q92 214 124 212 Q190 206 236 222 Q258 250 250 300 Q200 268 150 260 Q100 256 78 236 Z"
                fill={AREAS.lisan.color} fillOpacity="0.45" strokeWidth="2.5"
              />
              {/* teeth */}
              <rect x="66" y="198" width="14" height="22" rx="4" fill="#ffffff" fillOpacity="0.85" strokeWidth="2" />
              <rect x="70" y="238" width="12" height="18" rx="4" fill="#ffffff" fillOpacity="0.85" strokeWidth="2" />
              {/* lips */}
              <ellipse cx="55" cy="208" rx="9" ry="12" fill={AREAS.shafatan.color} fillOpacity="0.7" strokeWidth="2" />
              <ellipse cx="57" cy="244" rx="9" ry="11" fill={AREAS.shafatan.color} fillOpacity="0.7" strokeWidth="2" />
              {/* soft palate marker */}
              <path d="M236 198 Q262 205 262 240" strokeWidth="2" />
            </g>

            {MAKHARIJ.map((m) => {
              const isSel = m.id === selectedId;
              const isHover = m.id === hoverId;
              const dim = area !== null && m.area !== area;
              const color = AREAS[m.area].color;
              return (
                <g
                  key={m.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${m.id}. ${m.name[lang]} (${AREAS[m.area].name[lang]})`}
                  aria-pressed={isSel}
                  onClick={() => choosePoint(m.id)}
                  onKeyDown={(e) => onDotKey(e, m.id)}
                  onPointerEnter={() => setHoverId(m.id)}
                  onPointerLeave={() => setHoverId(null)}
                  onFocus={() => setHoverId(m.id)}
                  onBlur={() => setHoverId(null)}
                  className="cursor-pointer outline-none"
                  opacity={dim ? 0.2 : 1}
                >
                  <circle cx={m.x} cy={m.y} r={r * 1.7} fill="transparent" />
                  {isSel && (
                    <>
                      <circle cx={m.x} cy={m.y} r={r * 2.2} fill="url(#mk-glow)" opacity="0.6" />
                      <circle cx={m.x} cy={m.y} r={r * 1.5} fill="none" stroke={GOLD} strokeWidth={sw}>
                        <animate attributeName="r" values={`${r * 1.3};${r * 2.3};${r * 1.3}`} dur="1.4s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="1;0.15;1" dur="1.4s" repeatCount="indefinite" />
                      </circle>
                    </>
                  )}
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={isSel ? r * 1.1 : isHover ? r * 1.12 : r}
                    fill={isSel ? GOLD : color}
                    stroke={isSel || isHover ? "#fff" : LILAC}
                    strokeWidth={sw * (isHover ? 0.9 : 0.6)}
                  />
                  <text
                    x={m.x}
                    y={m.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={r * 1.05}
                    fontWeight="700"
                    fill={isSel ? "#3a1400" : "#fff"}
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  >
                    {m.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <button type="button" onClick={resetView} className="btn btn-glass min-h-[44px] self-start px-4 text-sm">
          {LABELS.reset[lang]}
        </button>

        <div className="glass p-4" aria-live="polite">
          {selected ? (
            <>
              <p className="text-sm font-semibold" style={{ color: LILAC }}>
                {LABELS.area[lang]}: {AREAS[selected.area].name[lang]}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-3" dir="rtl" role="group" aria-label={LABELS.letters[lang]}>
                {tiles.map((l) => {
                  const on = letter === l;
                  return (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setLetter(on ? null : l)}
                      className="flex h-24 min-w-24 items-center justify-center rounded-2xl border px-3 text-7xl leading-none transition-colors"
                      style={{
                        fontFamily: "var(--font-quran)",
                        color: on ? "#3a1400" : "#fff",
                        background: on ? GOLD : "#ffffff14",
                        borderColor: on ? GOLD : "#ffffff30",
                      }}
                    >
                      <span style={{ lineHeight: 1.8 }}>{l}</span>
                    </button>
                  );
                })}
              </div>
              <h2 className="mt-4 text-xl font-bold text-white">
                {selected.id}. {selected.name[lang]}
              </h2>
              <p className="mt-2 text-white/85">{selected.desc[lang]}</p>
              {selected.practice && (
                <Link href={`/mirror/${selected.practice}`} className="btn btn-sun mt-4">
                  {t("practise")}
                </Link>
              )}
            </>
          ) : (
            <p className="text-white/80">{area ? AREAS[area].name[lang] : LABELS.pickArea[lang]}</p>
          )}
        </div>

        {area && (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {listed.map((m) => {
              const on = m.id === selectedId;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => choosePoint(m.id)}
                    className="glass flex min-h-[56px] w-full items-center gap-3 p-3 text-start"
                    style={on ? { borderColor: GOLD } : undefined}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                      style={{ background: on ? GOLD : AREAS[m.area].color, color: on ? "#3a1400" : "#fff" }}
                    >
                      {m.id}
                    </span>
                    <span className="min-w-0 flex-1 text-sm font-semibold text-white">{m.name[lang]}</span>
                    <span className="text-2xl text-white" style={{ fontFamily: "var(--font-quran)" }} dir="rtl">
                      {m.letters}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
