"use client";
import Link from "next/link";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AREAS, MAKHARIJ, type Area } from "@/data/makharij";
import { useLang } from "@/lib/i18n";

const MAX_TILT = 18;
const AREA_KEYS = Object.keys(AREAS) as Area[];

export default function MakharijMap() {
  const { lang, t } = useLang();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState<Area | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement>(null);

  const visible = MAKHARIJ.filter((m) => !filter || m.area === filter);
  const selected = visible.find((m) => m.id === selectedId) ?? null;

  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    const clamp = (v: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, v));
    setTilt({ x: clamp(-py * 2 * MAX_TILT), y: clamp(px * 2 * MAX_TILT) });
  }
  const reset = () => setTilt({ x: 0, y: 0 });

  function onKey(e: KeyboardEvent<HTMLButtonElement>, id: number) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelectedId(id);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div
        className="card p-2 md:p-4"
        style={{ perspective: "900px" }}
        onPointerMove={onMove}
        onPointerLeave={reset}
        onPointerCancel={reset}
      >
        <div
          ref={stageRef}
          dir="ltr"
          className="relative mx-auto aspect-square w-full max-w-[28rem] motion-reduce:transform-none!"
          style={{
            transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            transformStyle: "preserve-3d",
            transition: "transform .15s ease-out",
          }}
        >
          <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" role="img" aria-label={t("makharijTitle")}>
            {/* head profile, face looking left */}
            <path
              d="M200 40 C130 40 90 80 85 120 L58 165 Q50 175 62 180 L58 198 Q54 212 58 222 Q54 232 58 244 L62 268 Q75 296 120 308 L150 330 L150 400 L310 400 L312 300 Q345 230 340 150 C335 80 270 40 200 40 Z"
              fill="var(--color-sand)" stroke="var(--color-ink)" strokeWidth="3" strokeLinejoin="round"
            />
            {/* nasal cavity */}
            <path d="M92 150 Q150 108 250 128 Q262 150 240 172 Q160 182 100 178 Z" fill="var(--color-jade)" opacity="0.22" />
            {/* mouth cavity and throat */}
            <path
              d="M64 222 L96 196 Q170 184 236 198 L262 240 L300 250 L304 380 L252 380 L250 300 Q226 262 170 256 L90 248 Z"
              fill="var(--color-ink)" opacity="0.14"
            />
            {/* tongue */}
            <path
              d="M78 236 Q92 214 124 212 Q190 206 236 222 Q258 250 250 300 Q200 268 150 260 Q100 256 78 236 Z"
              fill="var(--color-gold)" opacity="0.8" stroke="var(--color-ink)" strokeWidth="2"
            />
            {/* teeth */}
            <rect x="66" y="198" width="14" height="22" rx="4" fill="#fff" stroke="var(--color-ink)" strokeWidth="2" />
            <rect x="70" y="238" width="12" height="18" rx="4" fill="#fff" stroke="var(--color-ink)" strokeWidth="2" />
            {/* lips */}
            <ellipse cx="55" cy="208" rx="9" ry="12" fill="var(--color-rose)" stroke="var(--color-ink)" strokeWidth="2" />
            <ellipse cx="57" cy="244" rx="9" ry="11" fill="var(--color-rose)" stroke="var(--color-ink)" strokeWidth="2" />
            {/* soft palate marker */}
            <path d="M236 198 Q262 205 262 240" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" />
          </svg>

          {visible.map((m) => {
            const isSel = m.id === selectedId;
            const color = AREAS[m.area].color;
            return (
              <button
                key={m.id}
                type="button"
                aria-label={`${m.id}. ${m.name[lang]} (${AREAS[m.area].name[lang]})`}
                aria-pressed={isSel}
                onClick={() => setSelectedId(m.id)}
                onKeyDown={(e) => onKey(e, m.id)}
                className="group absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none"
                style={{ left: `${(m.x / 400) * 100}%`, top: `${(m.y / 400) * 100}%`, zIndex: isSel ? 2 : 1 }}
              >
                {isSel && (
                  <span
                    className="absolute h-7 w-7 animate-ping rounded-full motion-reduce:animate-none"
                    style={{ background: color, opacity: 0.5 }}
                  />
                )}
                <span
                  className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold text-white group-focus-visible:ring-2 group-focus-visible:ring-offset-2"
                  style={{
                    background: color,
                    borderColor: isSel ? "var(--color-ink)" : "#fff",
                    transform: isSel ? "scale(1.25)" : undefined,
                    textShadow: "0 0 2px rgba(0,0,0,.6)",
                  }}
                >
                  {m.id}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("makharij")}>
          {AREA_KEYS.map((a) => {
            const on = filter === a;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(on ? null : a)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3 text-sm font-semibold"
                style={{
                  borderColor: AREAS[a].color,
                  background: on ? "var(--color-jade-soft)" : "var(--color-card)",
                  color: "var(--color-ink)",
                }}
              >
                <span className="h-3 w-3 rounded-full" style={{ background: AREAS[a].color }} />
                {AREAS[a].name[lang]}
              </button>
            );
          })}
        </div>

        <div className="card p-4" aria-live="polite">
          {selected ? (
            <>
              <div className="quran text-center text-5xl" style={{ color: AREAS[selected.area].color }}>
                {selected.letters}
              </div>
              <h2 className="mt-2 text-lg font-bold">
                {selected.id}. {selected.name[lang]}
              </h2>
              <p className="text-sm text-muted">{AREAS[selected.area].name[lang]}</p>
              <p className="mt-2">{selected.desc[lang]}</p>
              {selected.practice && (
                <Link href={`/mirror/${selected.practice}`} className="btn btn-primary mt-4">
                  {t("practise")}
                </Link>
              )}
            </>
          ) : (
            <p className="text-muted">{t("makharijSub")}</p>
          )}
        </div>
      </div>
    </div>
  );
}
