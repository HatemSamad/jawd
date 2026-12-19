# جود Jawd: your AI tajweed coach

**Live:** https://jawd.vercel.app · **Track:** Islamic Technology & Gamified Learning · Conf Muslim '26 Hackathon

Jawd is an AI tajweed teacher that **listens to you recite Al-Fatiha live**, **watches your lips**, and corrects you word by word. Practice is a game of short levels with stars, XP and streaks, in English and Arabic (right-to-left).

> Best in **Chrome** on desktop or Android (speech recognition needs it). Allow the camera and microphone when asked.

## The problem
Millions of Muslims, especially kids and reverts, want to recite the Qur'an correctly but have no teacher available to listen, check their madd lengths, or watch their mouth shapes. Apps that only play audio can't tell you what *you* did wrong.

## What it does

### 1. Live Al-Fatiha teacher (`/fatiha`)
- **Follows you word by word** while you recite, using Chrome speech recognition and a word tracker (`src/lib/recitation-follow.ts`). Chrome's live guesses tend to autocomplete Al-Fatiha, so they may move the highlight only one word at a time. Moving into the next ayah needs a confirmed result, a real pause or clearly continued recitation. The whole current ayah is softly tinted, so your place is always clear.
- **Judges each ayah when you pause** (`src/lib/fatiha-judge.ts`): everything heard is aligned against the ayah with Uthmani-aware fuzzy matching. A word counts as *left out* only if it is missing **and** the audio was too short for it; otherwise it is marked *not clear*.
- **Counts your madd** (`src/lib/madd.ts`) in **your own harakah**, learned per ayah and saved on the device. The starting harakah is **0.32 s**, the median of 7 professional reciters measured from quran.com word timings (`src/data/fatiha-experts.json`). A held vowel is found as steady pitch + steady spectrum (per-frame pitch tracking and spectral change in `src/lib/audio.ts`), with the nasal hum of a final م/ن trimmed off.
- **Re-checks the whole take afterwards:** the full recording is decoded, cut into ayat at the real pauses, and every madd is measured again. Refined ayat show "🔬 Refined".
- **Marks mistakes on the word itself, with no popups:** pink wavy = left out, orange = madd, yellow dotted = not clear, pink dashed = lips. Tap a word for a plain explanation and **"Hear Alafasy say it"**.
- **Review:** stars, a score, and each ayah compared side by side with **Sheikh Mishary Alafasy** (word-highlighted rhythm bars). An AI teacher's report (Nebius) closes the session.
- Optional **"Watch lips"** camera checks that your lips close on م and ب words.

### 2. Calm, kid-friendly levels: one thing per screen
Every level is **① Watch/Listen → ② Try → ③ Stars**, with a step bar, a guide that shows one plain instruction as text, and **one big button** per screen. The only voice in the app is the reciter, Sheikh Mishary Alafasy. Measurement details are tucked under "for grown-ups" (`src/components/KidSteps.tsx`).

| Mode | How it works |
|---|---|
| **Mirror** (camera) | MediaPipe Face Landmarker (478 points + 52 blendshapes, on-device). Lip rounding, spreading and closure are measured from blendshapes or mouth-width geometry against your calibrated rest face. Levels: open, round, spread, close (م ب). |
| **Ishmam** (2 levels) | The rarest rule: silent lip-rounding in تَأْمَ۫نَّا (Yusuf 12:11). Level 1 learns *your* silent rounding. Level 2 records the lip timeline for the whole word and checks *where* the rounding happens: after the م, not during «ta'», released before «naa», and brief. |
| **Recite** (mic) | Natural madd (2), madd at a stop (2/4/6), necessary madd (6) and waqf (Surah Al-Ikhlas). Each madd level gives one instruction ("hold the stretch for 2 counts"), shows pace dots that fill at your own harakah, then shows how long you held it against the goal. Chrome speech recognition checks the words. |
| **AI coach** | Only the measurements (never audio or video) go to Nebius, which writes 2–3 sentences of specific, encouraging feedback in English or Arabic. |

Every failed try says **what went wrong** in plain words, for example "You rounded too early, during «ta'». Ishmam comes after the م, as the ن begins."

### 3. Makharij map (`/makharij`)
A head diagram of the articulation points with letter labels. Pick an area and it zooms to frame those points and their letters, all on one screen.

## Design
The "Mushaf" look: ivory paper, deep green and a thin gold frame around Qur'an text, with one accent and one action per screen and no gradients or confetti. Three directions were explored from Mobbin references (Paper, Night, Mushaf) and Mushaf was chosen. Demos play slowly enough for a child to follow.

## Sponsor tools
- **Kiro:** spec-driven development. Steering files are in [`.kiro/steering`](.kiro/steering) and the spec (requirements → design → tasks) is in [`.kiro/specs/jawd`](.kiro/specs/jawd). Kiro built the Makharij map, spec tasks 4 and 10 ([`src/components/MakharijMap.tsx`](src/components/MakharijMap.tsx)); screenshots are in [`docs/kiro`](docs/kiro).
- **Nebius Token Factory:** `Qwen/Qwen3-30B-A3B-Instruct-2507` through the OpenAI-compatible API writes the level coach feedback and the Al-Fatiha teacher's report: [`src/lib/nebius.ts`](src/lib/nebius.ts), [`src/app/api/feedback/route.ts`](src/app/api/feedback/route.ts).
- **Mobbin:** design research from shipped apps, saved in a "Jawd references" collection and in [`docs/mobbin`](docs/mobbin). It shaped the learning path (Imprint), stars and results (Finch, Uxcel), the big record button with live waveform (Speak, ElevenLabs, Babbel), mistakes marked in place (Duolingo, Speak), and the one-big-button kids' steps (Duolingo ABC).

Design choices also follow published guidance on children's UX: one idea per screen for small working memory and large tap targets (Nielsen Norman Group), and instructions as sound, picture and text together (Google's *Designing for kids*).

## What's real and what's not
- **Real, nothing mocked:** on-device face tracking, audio analysis (pitch, spectrum, timing), live speech-recognition following, ayah alignment, madd counting, the second-pass re-check, Alafasy audio and word timings (quran.com), and live Nebius feedback.
- **Limits:** speech recognition needs Chrome. Mouth-shape targets are tuned from phonetics references, not trained on a qari dataset, and audio measures depend on the mic and room noise. Jawd is a practice aid, not a scholarly ruling: always confirm with a qualified teacher.
- **Privacy:** video and audio are processed in the browser and never uploaded. Only numbers are sent for AI feedback.

## Run locally
```bash
npm install
cp .env.example .env.local   # add NEBIUS_API_KEY
npm run dev
```

**Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, MediaPipe Tasks Vision, Web Audio API, Web Speech API, Nebius Token Factory, quran.com API (Uthmani text, Alafasy audio and word timings), Vercel.

## Next
- The live teacher for more surahs (Al-Ikhlas, Al-Falaq, An-Nas): the tracker and judge already work for any surah.
- "Explain my mistake" with AI on each marked word, and a personal "practice next" plan after Al-Fatiha.
- A family duel mode, teacher dashboards for masjid classes, a choice of reciter, and an on-device Qur'an speech model for offline use.
