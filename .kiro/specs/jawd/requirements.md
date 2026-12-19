# Requirements: Jawd tajweed coach

## R1 Learning path
- WHEN a learner opens Jawd THEN they SHALL see a path of units (Mouth shapes, Madd, Ghunnah & Qalqalah, Waqf, Ishmam) with stars earned per level.
- WHEN a level is completed THEN the system SHALL award 1–3 stars and XP (10 per star) and update a daily streak, stored on the device.

## R2 Mirror (camera mouth-shape check)
- WHEN a learner starts a Mirror level THEN the system SHALL request the camera, track 478 face landmarks and 52 blendshapes on-device, and draw the lip outline live.
- The system SHALL compare jaw opening, lip rounding, lip spread and lip closure to the level's target shape and show a live hint for whatever is off ("round your lips more").
- WHEN the target shape is held for the required time THEN the level SHALL complete; faster completion earns more stars.
- Ishmam level: the system SHALL use camera and microphone together and pass only when the lips round while no sound is made, right after the learner has voiced the preceding syllable (Yusuf 12:11, تَأْمَ۫نَّا).
- No video SHALL leave the device.

## R3 Recite (audio check)
- WHEN a learner records a recitation THEN the system SHALL measure, on-device: longest sustained vowel (madd) in counts at the chosen tempo, nasal hum (ghunnah) duration, final release burst (qalqalah), and pauses (waqf).
- The system SHALL compare the measurement with the level's rule (e.g. madd lazim = 6 counts) and award stars deterministically.
- WHERE the browser supports speech recognition, the system SHALL transcribe the recitation and list missed or extra words against the ayah.
- The system SHALL send only the measurements and transcript (no audio) to Nebius Token Factory to generate 2–3 sentences of encouraging, specific feedback; IF Nebius is unavailable THEN rule-based feedback SHALL be shown.
- Each level SHALL offer a reference recitation (Al-Husary) to listen to first.

## R4 Makharij map
- The system SHALL show the 17 makharij grouped in 5 areas (Jawf, Halq, Lisan, Shafatan, Khayshum) on a side-view mouth diagram that can be tilted for a 3D effect.
- WHEN a point is selected THEN its letters, Arabic/English name and a one-line description SHALL be shown, with a link to practise it where a Mirror level exists.

## R5 Language & access
- The interface SHALL be available in English and Arabic (RTL), switchable from any page.
- Layout SHALL work at 360px width; all controls reachable by keyboard; text contrast AA.

## R6 Responsibility
- Feedback SHALL be about pronunciation practice only, never religious rulings, and SHALL recommend a qualified teacher for verification.
