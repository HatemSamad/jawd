import { NextResponse } from "next/server";
import { ask, NEBIUS_MODEL } from "@/lib/nebius";

export const runtime = "nodejs";

const SYSTEM = `You are Jawd, a warm, encouraging tajweed practice coach for beginners.
You receive objective measurements taken from a learner's recitation (no audio) and the tajweed rule being practised.
Write 2-3 short sentences: (1) what they did well, (2) the single most important fix with a concrete tip (counts, mouth/nose/throat action), (3) a short motivating line.
Base everything ONLY on the measurements given. Measurements are approximate; never claim certainty.
Never issue religious rulings or fatwas. Do not quote hadith or verses beyond the ayah given. Plain language, no jargon without explanation.
Reply in the requested language ("en" = English, "ar" = Arabic). Return JSON: {"feedback": "..."}`;

export async function POST(req: Request) {
  if (!process.env.NEBIUS_API_KEY) return NextResponse.json({ error: "nebius_not_configured" }, { status: 503 });
  try {
    const body = await req.json();
    const user = JSON.stringify({
      language: body.lang === "ar" ? "ar" : "en",
      rule: body.rule, level: body.title, ayah: body.ayah, focusWord: body.focus,
      target: body.target, measured: body.measured, missedWords: body.missed, stars: body.stars,
    }).slice(0, 4000);
    const out = await ask(SYSTEM, user, { json: true });
    let feedback = out;
    try { feedback = JSON.parse(out).feedback ?? out; } catch {}
    return NextResponse.json({ feedback: String(feedback).slice(0, 800), model: NEBIUS_MODEL });
  } catch (e) {
    console.error("nebius", e);
    return NextResponse.json({ error: "nebius_failed" }, { status: 502 });
  }
}
