# Design: Jawd

## Stack
Next.js 15 (App Router) + TypeScript + Tailwind v4, deployed on Vercel. All media processing runs in the browser; one server route calls Nebius.

## Architecture
```
Browser
 ├─ /                 Path (units → levels, stars, XP, streak)      src/app/page.tsx
 ├─ /mirror/[id]      Camera → MediaPipe FaceLandmarker (VIDEO mode, GPU)
 │                    blendshapes {jawOpen, mouthPucker, mouthFunnel, mouthStretch*, mouthRollLower}
 │                    + lip gap (landmarks 13–14 / eye span 33–263)  src/lib/face.ts
 │                    → target conditions (data/lessons.ts) → hold meter → stars
 ├─ /recite/[id]      Mic → AnalyserNode (20 ms frames: RMS, ZCR, spectral centroid)  src/lib/audio.ts
 │                    → noise-floor calibration → voiced segments →
 │                      madd (longest stable run) · ghunnah (low-centroid run) · qalqalah (dip + short burst at end) · waqf (gaps ≥350 ms)
 │                    + webkitSpeechRecognition (ar-SA) word diff
 │                    → deterministic stars + POST /api/feedback
 ├─ /makharij         MakharijMap (SVG side view, CSS 3D tilt)      src/components/MakharijMap.tsx
 └─ localStorage      progress {stars per level, xp, streak, lastDay} src/lib/progress.ts
Server
 └─ /api/feedback     Nebius Token Factory (OpenAI-compatible), JSON-mode coach text   src/lib/nebius.ts
```

## Data
- `src/data/ayat.json`: Uthmani text (quran.com API) for 1, 108, 112, 12:11.
- `src/data/lessons.ts`: units and levels (kind mirror|recite, target, rule, ayah refs, bilingual copy).
- `src/data/makharij.ts`: 17 makharij with area, letters, names, descriptions, diagram coordinates.

## i18n
`src/lib/i18n.tsx`: `LangProvider`, `useLang()` → `{ lang, t(key), dir, toggle }`. Sets `<html dir lang>`.

## Visual language
Warm sand background, deep green primary, gold accents for stars/XP. Rounded cards, large touch targets, Amiri Quran for ayat, system sans for UI.
Tokens (Tailwind theme): `bg-sand`, `text-ink`, `bg-jade`, `text-jade`, `bg-gold`, `bg-card`, `border-line`. UI patterns referenced from Mobbin (learning-path and progress screens; see docs/mobbin).

## Scoring
- Mirror: stars by time-to-hold (≤5 s ★★★, ≤10 s ★★, else ★).
- Madd/ghunnah: |measured − target counts| ≤0.75 ★★★, ≤1.5 ★★, else ★.
- Qalqalah: burst detected ★★★ (with clean stop), weak ★★, none ★.
- Waqf: pauses == expected and no mid-ayah stops ★★★, off by one ★★, else ★.
