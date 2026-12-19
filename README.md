# جود Jawd: AI tajweed coach

**Live:** https://jawd.vercel.app · **Track:** Islamic Technology & Gamified Learning · Conf Muslim '26 Hackathon

Jawd helps beginners fix their tajweed by **seeing their lips** and **hearing their recitation**, then turning practice into a game with stars, XP and streaks. English and Arabic.

## What it does
| Mode | How it works |
|---|---|
| **Mirror** (camera) | MediaPipe Face Landmarker tracks 478 face points + 52 blendshapes on-device. Jawd compares jaw opening, lip rounding, lip spread, lip closure and lower-lip position to a target shape for each letter (ا و ي م ب ف) and gives live hints ("round your lips more"). |
| **Ishmam boss** | The rarest rule: silent lip-rounding in تَأْمَ۫نَّا (Yusuf 12:11). Jawd uses **camera + microphone together**: it passes only when the lips round while the mic hears silence, right after you voice "ta'ma…". |
| **Recite** (mic) | Web Audio analysis (20 ms frames: loudness, zero-crossing rate, spectral centroid) measures **madd length in counts** at your chosen tempo, **ghunnah** duration (low-centroid nasal hum), the **qalqalah** bounce (dip + short burst at a stop) and **waqf** pauses. Chrome speech recognition checks the words against the ayah. |
| **AI coach** | Only the measurements (never audio) go to **Nebius Token Factory** (Qwen3-30B-A3B), which writes 2–3 sentences of specific, encouraging feedback in English or Arabic. |
| **Makharij map** | Interactive side-view map of the 17 articulation points with 3D tilt, area filters and links to practise. |

Levels: Mouth shapes → Madd (2 · 2/4/6 · 6 counts) → Ghunnah & Qalqalah → Waqf (Surah Al-Ikhlas) → Ishmam.

## Sponsor tools
- **Kiro**: spec-driven development. Steering in [`.kiro/steering`](.kiro/steering), spec (requirements → design → tasks) in [`.kiro/specs/jawd`](.kiro/specs/jawd). Kiro implemented task 4, the Makharij map ([`src/components/MakharijMap.tsx`](src/components/MakharijMap.tsx)); screenshot in [`docs/kiro`](docs/kiro).
- **Nebius**: Token Factory (OpenAI-compatible API) powers the coach feedback: [`src/lib/nebius.ts`](src/lib/nebius.ts), [`src/app/api/feedback/route.ts`](src/app/api/feedback/route.ts).
- **Mobbin**: UI patterns from shipped apps, saved in a Mobbin collection and in [`docs/mobbin`](docs/mobbin): unit/lesson path with a "Start" bubble (Imprint), results with stars and stat rows (Uxcel, Finch), big record button with live waveform (Speak, ElevenLabs, Babbel).

## What's real and what's simplified
- Real: on-device face tracking, real-time audio measurements, deterministic star scoring, live Nebius feedback, word check.
- Simplified: target mouth shapes are hand-tuned thresholds from phonetics references, not trained on a qari dataset; audio measures are approximate (noise and mic quality matter). Jawd is a practice aid. Always confirm with a qualified teacher. It never gives religious rulings.
- Privacy: video and audio are processed in the browser and never uploaded.

## Run locally
```bash
npm install
cp .env.example .env.local   # add NEBIUS_API_KEY
npm run dev
```
Stack: Next.js 15, TypeScript, Tailwind v4, MediaPipe Tasks Vision, Web Audio, Web Speech, Nebius Token Factory, Vercel. Quran text: quran.com API (Uthmani). Reference audio: Sheikh Mahmoud Khalil Al-Husary via everyayah.com.

## Next
Train mouth-shape models on teacher recordings, phoneme-level Arabic ASR for every makhraj, teacher dashboards for masjid classes, more surahs and a family challenge mode.
