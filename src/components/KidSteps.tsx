"use client";
// Kid-simple building blocks (from NN/g + Google "building for kids" guidance): one step at a time with a
// visible step bar, instructions as text AND voice from a friendly guide, and one huge button per step.
import Link from "next/link";
import { Icon } from "@/components/Icons";

export function StepBar({ step, labels }: { step: 0 | 1 | 2; labels: [string, string, string] }) {
  const icons = ["sparkle", "mic", "star"] as const;
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <Link href="/" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Back to the path"><Icon name="x" className="h-5 w-5" /></Link>
      <ol className="flex flex-1 items-center gap-1.5 sm:gap-2">
        {labels.map((t, k) => (
          <li key={t} className="flex flex-1 items-center gap-1.5 sm:gap-2">
            <span className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-sm font-extrabold transition sm:text-base ${k < step ? "bg-mint text-night" : k === step ? "bg-sun text-night shadow-[0_4px_0_#b8860b]" : "bg-white/10 text-lilac"}`}>
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-night/15">{k < step ? <Icon name="check" className="h-4 w-4" /> : <Icon name={icons[k]} className="h-4 w-4" />}</span>
              <span className="truncate">{t}</span>
            </span>
            {k < 2 && <span className={`h-1 w-3 shrink-0 rounded-full sm:w-5 ${k < step ? "bg-mint" : "bg-white/15"}`} />}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Spoken instructions were removed on purpose: the only voice in Jawd is the reciter. */
export function say(_text: string, _ar: boolean) {}

/** The Jawd guide: logo + speech bubble + replay / mute. Speaks the text once when it appears. */
export function Guide({ text, tone = "info" }: { text: string; ar: boolean; auto?: boolean; tone?: "info" | "good" | "bad" }) {
  return (
    <div className="flex items-end gap-3">
      <img src="/logo.png" alt="" className="bob h-16 w-16 shrink-0 rounded-2xl shadow-[0_5px_0_rgba(0,0,0,.3)]" />
      <div className={`relative flex-1 rounded-3xl rounded-bl-md p-4 text-lg font-bold shadow-[0_5px_0_rgba(0,0,0,.25)] ${tone === "good" ? "bg-mint text-night" : tone === "bad" ? "bg-pink text-white" : "bg-white text-night"}`}>
        <p>{text}</p>
      </div>
    </div>
  );
}

/** One huge, unmistakable action (≥ 2 cm tall), icon + words, never words alone. */
export function BigButton({ onClick, icon, children, tone = "sun", disabled }: { onClick: () => void; icon: "play" | "mic" | "camera" | "check" | "sparkle"; children: React.ReactNode; tone?: "sun" | "pink" | "mint"; disabled?: boolean }) {
  const c = tone === "pink" ? "from-[#ff74b5] to-[#ff3d94] text-white shadow-[0_7px_0_#b81d66]" : tone === "mint" ? "from-[#6ff0c0] to-[#2fd197] text-night shadow-[0_7px_0_#16936a]" : "from-[#ffd86b] to-[#ffb72e] text-night shadow-[0_7px_0_#b8860b]";
  return (
    <button onClick={onClick} disabled={disabled} className={`flex min-h-[78px] w-full items-center justify-center gap-3 rounded-[1.75rem] bg-gradient-to-b px-6 text-2xl font-extrabold transition hover:brightness-105 active:translate-y-1 active:shadow-none disabled:opacity-50 ${c}`}>
      <span className="grid h-11 w-11 place-items-center rounded-full bg-white/30"><Icon name={icon} className="h-6 w-6" /></span>{children}
    </button>
  );
}
