// Server-only client for Nebius Token Factory (OpenAI-compatible). Never import from client components.
import OpenAI from "openai";

export const NEBIUS_MODEL = process.env.NEBIUS_MODEL ?? "Qwen/Qwen3-30B-A3B-Instruct-2507";

export function nebius() {
  const apiKey = process.env.NEBIUS_API_KEY;
  if (!apiKey) throw new Error("NEBIUS_API_KEY is not set");
  return new OpenAI({ apiKey, baseURL: "https://api.tokenfactory.nebius.com/v1/" });
}

export async function ask(system: string, user: string, opts: { json?: boolean } = {}) {
  const res = await nebius().chat.completions.create({
    model: NEBIUS_MODEL,
    temperature: 0.4,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    ...(opts.json ? { response_format: { type: "json_object" as const } } : {}),
  });
  return res.choices[0]?.message?.content ?? "";
}
