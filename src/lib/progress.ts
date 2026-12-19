"use client";
import { useEffect, useState } from "react";

export type Progress = { stars: Record<string, number>; xp: number; streak: number; lastDay: string };
const KEY = "jawd-progress";
const empty: Progress = { stars: {}, xp: 0, streak: 0, lastDay: "" };
const today = () => new Date().toISOString().slice(0, 10);

function read(): Progress {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return empty; }
}

export function award(levelId: string, stars: number): Progress {
  const p = read();
  const prev = p.stars[levelId] ?? 0;
  if (stars > prev) { p.xp += (stars - prev) * 10; p.stars[levelId] = stars; }
  p.xp += 5; // practice bonus
  const d = today();
  if (p.lastDay !== d) {
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    p.streak = p.lastDay === y ? p.streak + 1 : 1;
    p.lastDay = d;
  }
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  window.dispatchEvent(new Event("jawd-progress"));
  return p;
}

export function useProgress() {
  const [p, setP] = useState<Progress>(empty);
  useEffect(() => {
    const u = () => setP(read());
    u();
    window.addEventListener("jawd-progress", u);
    return () => window.removeEventListener("jawd-progress", u);
  }, []);
  return p;
}
