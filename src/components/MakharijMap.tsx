"use client";
// Placeholder: Kiro builds the full interactive map (see .kiro/specs/jawd/tasks.md task 4).
import { AREAS, MAKHARIJ } from "@/data/makharij";
import { useLang } from "@/lib/i18n";

export default function MakharijMap() {
  const { lang } = useLang();
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {MAKHARIJ.map((m) => (
        <li key={m.id} className="card p-4" style={{ borderInlineStart: `6px solid ${AREAS[m.area].color}` }}>
          <div className="quran text-3xl">{m.letters}</div>
          <div className="font-semibold">{m.id}. {m.name[lang]}</div>
          <p className="text-sm text-muted">{m.desc[lang]}</p>
        </li>
      ))}
    </ul>
  );
}
