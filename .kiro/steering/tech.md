# Tech steering
- Next.js 15 App Router, TypeScript, Tailwind CSS. Deployed on Vercel.
- AI: Nebius Token Factory via the OpenAI SDK (`src/lib/nebius.ts`), called only from server code (route handlers / server actions). Key in `NEBIUS_API_KEY`, never committed.
- The model must not issue religious, legal or medical rulings; it points users to qualified scholars/professionals.
- Keep it small: no database unless required; prefer local state / JSON files for the demo.
