"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { audioUrl, ayah, level, LEVELS, type MirrorLevel, type Feature } from "@/data/lessons";
import { drawLips, failing, features, loadFaceLandmarker, type Features } from "@/lib/face";
import { openMic } from "@/lib/audio";
import { useLang } from "@/lib/i18n";
import { award } from "@/lib/progress";
import Stars from "@/components/Stars";
import Confetti, { StatRows } from "@/components/Confetti";
import MouthShape from "@/components/MouthShape";

const LABEL: Record<Feature, { en: string; ar: string }> = {
  jawOpen: { en: "Jaw open", ar: "فتح الفك" },
  pucker: { en: "Lip rounding", ar: "ضم الشفتين" },
  spread: { en: "Lip spread", ar: "بسط الشفتين" },
  lipGap: { en: "Lip gap", ar: "انفراج الشفتين" },
  rollLower: { en: "Lower lip in", ar: "الشفة السفلى للداخل" },
};

export default function MirrorPage() {
  const { id } = useParams<{ id: string }>();
  const l = level(id) as MirrorLevel | undefined;
  const { t, lang } = useLang();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "live" | "done" | "error">("idle");
  const [feat, setFeat] = useState<Features | null>(null);
  const [hint, setHint] = useState("");
  const [hold, setHold] = useState(0);
  const [silent, setSilent] = useState<boolean | null>(null);
  const [stars, setStars] = useState(0);
  const [secs, setSecs] = useState(0);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => () => stopRef.current(), []);
  if (!l || l.kind !== "mirror") return <p className="pt-10">Not found</p>;
  const nextId = LEVELS[LEVELS.findIndex((x) => x.id === l.id) + 1]?.id;
  const next = nextId ? level(nextId) : undefined;

  async function start() {
    setState("loading"); setHold(0); setStars(0);
    try {
      const [fl, stream] = await Promise.all([
        loadFaceLandmarker(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } }),
      ]);
      const mic = l!.silent ? await openMic() : null;
      const v = video.current!;
      v.srcObject = stream; await v.play();
      const c = canvas.current!; c.width = v.videoWidth; c.height = v.videoHeight;
      const ctx = c.getContext("2d")!;
      setState("live");
      const t0 = performance.now();
      let held = 0, last = t0, raf = 0, noise = 0, nN = 0, lastVoiced = 0, alive = true;
      const loop = () => {
        if (!alive) return;
        const now = performance.now(), dt = now - last; last = now;
        let micOk = true;
        if (mic) {
          const { rms } = mic.sample();
          if (now - t0 < 700) { noise += rms; nN++; }
          const thr = Math.max((noise / Math.max(nN, 1)) * 2.5, 0.012);
          const quiet = rms < thr;
          if (!quiet) lastVoiced = now;
          setSilent(quiet);
          micOk = now - t0 > 700 && quiet && lastVoiced > 0 && now - lastVoiced < 1800;
        }
        const r = fl.detectForVideo(v, now);
        const lm = r.faceLandmarks?.[0];
        if (lm && r.faceBlendshapes?.[0]) {
          const f = features(lm, r.faceBlendshapes[0].categories);
          const bad = failing(f, l!.conds);
          const ok = bad.length === 0 && micOk;
          drawLips(ctx, lm, ok);
          setFeat(f);
          setHint(bad[0]?.hint[lang] ?? (!micOk && l!.silent ? (lang === "ar" ? "قل «تَأْمَـ» ثم ضمّ شفتيك بصمت" : "Say \"ta'ma…\" then round your lips silently") : ""));
          held = ok ? held + dt : Math.max(0, held - dt * 0.5);
          setHold(Math.min(1, held / l!.holdMs));
          if (held >= l!.holdMs) {
            const secs = (now - t0) / 1000;
            const s = secs <= 6 ? 3 : secs <= 12 ? 2 : 1;
            setStars(s); setSecs(secs); award(l!.id, s); setState("done"); stop(); return;
          }
        } else { ctx.clearRect(0, 0, c.width, c.height); setHint(lang === "ar" ? "اجعل وجهك داخل الإطار" : "Bring your face into the frame"); }
        raf = requestAnimationFrame(loop);
      };
      const stop = () => { alive = false; cancelAnimationFrame(raf); stream.getTracks().forEach((x) => x.stop()); mic?.close(); };
      stopRef.current = stop;
      raf = requestAnimationFrame(loop);
    } catch (e) { console.error(e); setState("error"); }
  }

  return (
    <div className="pt-6">
      <Link href="/" className="text-sm text-muted hover:text-jade">← {t("back")}</Link>
      <div className="mt-3 flex items-center gap-4">
        <MouthShape shape={l.shape} />
        <div>
          <h1 className="text-2xl font-bold">{l.title[lang]}</h1>
          <p className="quran text-4xl text-jade">{l.letter}</p>
        </div>
      </div>
      <div className="card mt-4 p-4">
        <h2 className="text-sm font-semibold text-muted">{t("howTo")}</h2>
        <p className="mt-1">{l.how[lang]}</p>
        {l.ayah && (
          <div className="mt-3 rounded-xl bg-jade-soft p-3">
            <p className="quran text-2xl">{ayah(l.ayah)}</p>
            <audio controls src={audioUrl(l.ayah)} className="mt-2 w-full" preload="none" aria-label={t("listen")} />
          </div>
        )}
      </div>

      <div className="relative mt-4 overflow-hidden rounded-2xl bg-ink/90" style={{ aspectRatio: "4 / 3" }}>
        <video ref={video} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas ref={canvas} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        {state !== "live" && (
          <div className="absolute inset-0 grid place-items-center bg-ink/70 p-6 text-center text-white">
            {state === "loading" ? <p>{t("loadingModel")}</p>
              : state === "done" ? (
                <div className="pop w-full max-w-xs">
                  {stars === 3 && <Confetti />}
                  <Stars n={stars} big />
                  <p className="mt-2 text-2xl font-bold">{t("great")}</p>
                  <StatRows rows={[{ icon: "⭐", label: t("xp"), value: `+${stars * 10 + 5}` }, { icon: "⏱", label: lang === "ar" ? "المدة" : "Time", value: `${secs.toFixed(1)}s` }]} />
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button className="btn btn-ghost text-ink" onClick={start}>{t("tryAgain")}</button>
                    {next && <Link className="btn btn-primary" href={`/${next.kind}/${next.id}`}>{t("next")} →</Link>}
                  </div>
                </div>
              ) : (
                <div>
                  {state === "error" && <p className="mb-3 text-gold">{lang === "ar" ? "تعذّر تشغيل الكاميرا. اسمح بالوصول وحاول مجددًا." : "Couldn't start the camera. Allow access and try again."}</p>}
                  <button className="btn btn-primary text-lg" onClick={start}>📷 {t("startCam")}</button>
                  <p className="mt-3 text-xs opacity-80">{t("privacy")}</p>
                </div>
              )}
          </div>
        )}
        {state === "live" && (
          <>
            <div className="absolute inset-x-3 top-3 rounded-full bg-black/50 p-1">
              <div className="h-3 rounded-full bg-[#2fd39a] transition-[width] duration-100" style={{ width: `${hold * 100}%` }} />
            </div>
            {hint && <p className="absolute inset-x-3 bottom-3 rounded-xl bg-black/60 p-2 text-center text-white">{hint}</p>}
          </>
        )}
      </div>

      {feat && state === "live" && (
        <div className="card mt-4 grid gap-2 p-4 sm:grid-cols-2">
          {l.conds.map((c) => {
            const v = feat[c.f], max = c.f === "lipGap" ? 0.3 : 1;
            const ok = !((c.min !== undefined && v < c.min) || (c.max !== undefined && v > c.max));
            return (
              <div key={c.f}>
                <div className="flex justify-between text-sm"><span>{LABEL[c.f][lang]}</span><span className={ok ? "text-jade" : "text-gold"}>{ok ? "✓" : "…"}</span></div>
                <div className="relative mt-1 h-2.5 rounded-full bg-line">
                  <div className={`h-2.5 rounded-full ${ok ? "bg-jade" : "bg-gold"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />
                  {c.min !== undefined && <span className="absolute -top-1 h-4.5 w-0.5 bg-ink" style={{ insetInlineStart: `${(c.min / max) * 100}%` }} />}
                  {c.max !== undefined && <span className="absolute -top-1 h-4.5 w-0.5 bg-rose" style={{ insetInlineStart: `${(c.max / max) * 100}%` }} />}
                </div>
              </div>
            );
          })}
          {l.silent && <div className="text-sm">🎙 {silent === null ? "…" : silent ? t("silent") : t("sound")}</div>}
        </div>
      )}
      <p className="mt-4 text-center text-xs text-muted">{t("teacher")}</p>
    </div>
  );
}
