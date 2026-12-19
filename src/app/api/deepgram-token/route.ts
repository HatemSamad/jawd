import { NextResponse } from "next/server";

// Short-lived Deepgram grant for live word-following (same approach as the Tajweed project):
// the browser gets a 60-second token, never the real key. Without DEEPGRAM_API_KEY the page
// silently falls back to Chrome's speech recognition.
const hits = new Map<string, number[]>();
export async function POST(request: Request) {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now(), recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 12) return NextResponse.json({ error: "slow down" }, { status: 429 });
  hits.set(ip, [...recent, now]);
  try {
    const g = await fetch("https://api.deepgram.com/v1/auth/grant", {
      method: "POST", headers: { Authorization: `Token ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ ttl_seconds: 60 }),
    });
    const d = await g.json();
    if (g.ok && d.access_token) return NextResponse.json({ key: d.access_token, scheme: "bearer" });
    console.error("deepgram grant failed", g.status);
  } catch (e) { console.error("deepgram grant error", e); }
  return NextResponse.json({ error: "unavailable" }, { status: 502 });
}
