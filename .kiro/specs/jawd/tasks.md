# Tasks: Jawd

- [x] 1. Scaffold Next.js + Tailwind, Nebius client, steering docs
- [x] 2. Quran text + lesson data (`src/data/ayat.json`, `src/data/lessons.ts`)
- [x] 3. i18n provider and progress store (`src/lib/i18n.tsx`, `src/lib/progress.ts`)
- [ ] 4. Build the Makharij map component (`src/components/MakharijMap.tsx`), built with Kiro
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
