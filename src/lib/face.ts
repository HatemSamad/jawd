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
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task", delegate },
        runningMode: "VIDEO" as const, numFaces: 1, outputFaceBlendshapes: true,
      });
      try { return await FaceLandmarker.createFromOptions(files, opts("GPU")); }
      catch { return await FaceLandmarker.createFromOptions(files, opts("CPU")); }
    })();
  }
  return landmarker;
}

export type Features = Record<Feature, number> & { thick: number; width: number };
export type Baseline = { thick: number; pucker: number; spread: number; width?: number };

const d = (a: NormalizedLandmark, b: NormalizedLandmark) => Math.hypot(a.x - b.x, a.y - b.y);

export function features(lm: NormalizedLandmark[], shapes: { categoryName: string; score: number }[], base?: Baseline | null): Features {
  const b = Object.fromEntries(shapes.map((s) => [s.categoryName, s.score]));
  const eye = d(lm[33], lm[263]) || 1;
  // lower-lip visible thickness: inner lower lip (14) to outer lower lip (17). It shrinks when the lip is tucked under the teeth (ف).
  const thick = d(lm[14], lm[17]) / eye;
  const roll = b.mouthRollLower ?? 0;
  const tuck = Math.max(roll * 1.4, base ? Math.max(0, 1 - thick / base.thick) * 1.3 : 0);
  const rawPucker = Math.max(b.mouthPucker ?? 0, (b.mouthFunnel ?? 0) * 0.9);
  const rawSpread = Math.max(((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2, ((b.mouthStretchLeft ?? 0) + (b.mouthStretchRight ?? 0)) / 2);
  return {
    jawOpen: b.jawOpen ?? 0,
    // relative to the learner's relaxed face, so a naturally pouty or smiley resting mouth doesn't pass by itself
    // Rounding = the blendshape score OR the mouth getting narrower than at rest (corners 61–291 move inward),
    // whichever is stronger: the geometry still works when the blendshape model under-reads a pout.
    pucker: base ? Math.max(Math.max(0, rawPucker - base.pucker * 0.8), base.width ? Math.max(0, 1 - d(lm[61], lm[291]) / eye / base.width) * 2.4 : 0) : rawPucker,
    // spreading = blendshapes OR the mouth getting wider than at rest
    spread: base ? Math.max(Math.max(0, rawSpread - base.spread * 0.8), base.width ? Math.max(0, d(lm[61], lm[291]) / eye / base.width - 1) * 2.5 : 0) : rawSpread,
    lipGap: d(lm[13], lm[14]) / eye,
    rollLower: roll,
    tuck: Math.min(1, tuck),
    thick,
    width: d(lm[61], lm[291]) / eye,
  };
}

export const failing = (f: Features, conds: Cond[]) =>
  conds.filter((c) => (c.min !== undefined && f[c.f] < c.min) || (c.max !== undefined && f[c.f] > c.max));

const OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];

// Draws only the mouth region of the video, zoomed in and mirrored, with the lip outline on top.
let box = { x: 0, y: 0, w: 0, h: 0 };
export function drawMouth(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, lm: NormalizedLandmark[] | undefined, ok: boolean) {
  const { width: cw, height: ch } = ctx.canvas;
  const vw = video.videoWidth, vh = video.videoHeight;
  if (lm) {
    const xs = OUTER.map((i) => lm[i].x * vw), ys = OUTER.map((i) => lm[i].y * vh);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const mw = (Math.max(...xs) - Math.min(...xs)) * 2.3;
    const target = { w: mw, h: (mw * ch) / cw, x: 0, y: 0 };
    target.x = mx - target.w / 2; target.y = my - target.h / 2 + target.h * 0.04;
    const k = box.w ? 0.25 : 1;
    box = { x: box.x + (target.x - box.x) * k, y: box.y + (target.y - box.y) * k, w: box.w + (target.w - box.w) * k, h: box.h + (target.h - box.h) * k };
  } else if (!box.w) { box = { x: vw * 0.25, y: vh * 0.45, w: vw * 0.5, h: vh * 0.375 }; }
  ctx.save();
  ctx.translate(cw, 0); ctx.scale(-1, 1);
  ctx.drawImage(video, box.x, box.y, box.w, box.h, 0, 0, cw, ch);
  if (lm) {
    const px = (i: number) => ((lm[i].x * vw - box.x) / box.w) * cw, py = (i: number) => ((lm[i].y * vh - box.y) / box.h) * ch;
    ctx.lineWidth = Math.max(3, cw / 130);
    ctx.strokeStyle = ok ? "#3ee0a1" : "#ffc83d";
    ctx.shadowColor = ok ? "#3ee0a1" : "#ffc83d"; ctx.shadowBlur = 14;
    for (const ring of [OUTER, INNER]) {
      ctx.beginPath();
      ring.forEach((i, j) => (j ? ctx.lineTo(px(i), py(i)) : ctx.moveTo(px(i), py(i))));
      ctx.closePath(); ctx.stroke();
    }
  }
  ctx.restore();
}
export function resetMouthBox() { box = { x: 0, y: 0, w: 0, h: 0 }; }
