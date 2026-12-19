# Tasks: Jawd

- [x] 1. Scaffold Next.js + Tailwind, Nebius client, steering docs
- [x] 2. Quran text + lesson data (`src/data/ayat.json`, `src/data/lessons.ts`)
- [x] 3. i18n provider and progress store (`src/lib/i18n.tsx`, `src/lib/progress.ts`)
- [x] 4. Build the Makharij map component (`src/components/MakharijMap.tsx`), built with Kiro
  - Default export `MakharijMap()` (client component, `"use client"`), no props.
  - Read points from `src/data/makharij.ts` (`MAKHARIJ`, `AREAS`). Use `useLang()` from `@/lib/i18n` for `lang` (`"en" | "ar"`) and pick `name[lang]` / `desc[lang]`.
  - Draw an SVG side view (viewBox `0 0 400 400`, face looking left) of head: nasal cavity, mouth, tongue, teeth, lips, throat. Simple flat shapes, Tailwind theme colors (`var(--color-jade)`, `var(--color-gold)`, `var(--color-sand)`, `var(--color-ink)`).
  - Place a numbered, colored dot per makhraj at its `x`,`y`, colored by area. Click/Enter selects it; the selected dot pulses.
  - 3D: wrap the SVG in a container with CSS `perspective` and rotate it with pointer movement (max ±18°) for a tilt effect; reset on leave. Respect `prefers-reduced-motion`.
  - Side panel (below on mobile): area chips to filter, selected point's letters in big Arabic, name, description, and a "Practise" link to `/mirror/<practice>` when `practice` is set.
  - Must work at 360px wide and be keyboard accessible (dots are buttons with aria-labels).
- [x] 5. Mirror levels: camera + MediaPipe Face Landmarker, target shapes, live hints, ishmam (camera + mic)
- [x] 6. Recite levels: audio analysis (madd, ghunnah, qalqalah, waqf) + speech recognition diff
- [x] 7. `/api/feedback` with Nebius Token Factory + rule-based fallback
- [x] 8. Path home page, XP, streak, stars; EN/AR toggle
- [ ] 9. Deploy to Vercel, README with sponsor usage, demo video

- [ ] 10. Redesign the Makharij map (`src/components/MakharijMap.tsx`), built with Kiro
  - Remove the pointer-move 3D tilt completely. Nothing moves on hover except a subtle highlight of the hovered dot.
  - Layout: the diagram is big and spread out (full width on mobile, ~60% on desktop), the info panel beside it (below on mobile).
  - Night-galaxy theme: the page background is dark purple (#14053f). Use white/lilac (#c9b8ff) outlines, the area colours from `AREAS`, gold (#ffc83d) for the selected point. Cards: `glass` class. Buttons: `btn btn-sun` / `btn btn-glass`.
  - Area chips across the top (Jawf, Halq, Lisan, Shafatan, Khayshum + "All"). Choosing an area ZOOMS the SVG into that region (animate the SVG `viewBox` smoothly over ~400 ms with requestAnimationFrame, respecting prefers-reduced-motion), dims other areas, and lists that area's makharij as cards.
  - Selecting a point zooms closer onto it, shows a gold pulsing ring, and the panel shows: the letters VERY big (font-family `var(--font-quran)`), each letter as its own tappable tile; the name (en/ar via `useLang()`); the description; and the area name.
  - Zoom regions (viewBox x y w h on the 400x400 diagram): all `0 0 400 400`; shafatan `20 170 110 110`; lisan `50 150 230 130`; halq `220 220 120 140`; jawf `100 170 160 130`; khayshum `80 90 160 110`. A selected point: a 120x120 box centred on it.
  - Add a "Reset view" button. Keyboard: dots are buttons with aria-labels; Escape resets.
  - Keep using `MAKHARIJ`, `AREAS` from `src/data/makharij.ts` and `useLang()` from `@/lib/i18n`. Only edit `src/components/MakharijMap.tsx`. Do not run npm install or edit other files.
