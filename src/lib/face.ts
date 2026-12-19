"use client";
// On-device face tracking with MediaPipe Face Landmarker (478 landmarks + 52 blendshapes).
import type { FaceLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { Cond, Feature } from "@/data/lessons";

const VER = "0.10.14";
let landmarker: Promise<FaceLandmarker> | null = null;

export function loadFaceLandmarker() {
  if (!landmarker) {
    landmarker = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`);
      const opts = (delegate: "GPU" | "CPU") => ({
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate,
        },
        runningMode: "VIDEO" as const,
        numFaces: 1,
        outputFaceBlendshapes: true,
      });
      try { return await FaceLandmarker.createFromOptions(files, opts("GPU")); }
      catch { return await FaceLandmarker.createFromOptions(files, opts("CPU")); }
    })();
  }
  return landmarker;
}

export type Features = Record<Feature, number>;

const d = (a: NormalizedLandmark, b: NormalizedLandmark) => Math.hypot(a.x - b.x, a.y - b.y);

export function features(lm: NormalizedLandmark[], shapes: { categoryName: string; score: number }[]): Features {
  const b = Object.fromEntries(shapes.map((s) => [s.categoryName, s.score]));
  const eye = d(lm[33], lm[263]) || 1;
  return {
    jawOpen: b.jawOpen ?? 0,
    pucker: Math.max(b.mouthPucker ?? 0, (b.mouthFunnel ?? 0) * 0.9),
    spread: Math.max(((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2, ((b.mouthStretchLeft ?? 0) + (b.mouthStretchRight ?? 0)) / 2),
    lipGap: d(lm[13], lm[14]) / eye,
    rollLower: b.mouthRollLower ?? 0,
  };
}

export const failing = (f: Features, conds: Cond[]) =>
  conds.filter((c) => (c.min !== undefined && f[c.f] < c.min) || (c.max !== undefined && f[c.f] > c.max));

const OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];

export function drawLips(ctx: CanvasRenderingContext2D, lm: NormalizedLandmark[], ok: boolean) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = Math.max(2, w / 220);
  ctx.strokeStyle = ok ? "#2fd39a" : "#f0bb55";
  ctx.fillStyle = ok ? "rgba(47,211,154,.18)" : "rgba(240,187,85,.12)";
  for (const ring of [OUTER, INNER]) {
    ctx.beginPath();
    ring.forEach((i, k) => (k ? ctx.lineTo(lm[i].x * w, lm[i].y * h) : ctx.moveTo(lm[i].x * w, lm[i].y * h)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // jaw / chin guide dots
  ctx.fillStyle = ok ? "#2fd39a" : "#f0bb55";
  for (const i of [152, 13, 14]) { ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, ctx.lineWidth * 1.6, 0, 7); ctx.fill(); }
}
