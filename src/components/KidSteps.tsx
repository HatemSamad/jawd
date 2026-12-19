"use client";
// Kid-simple building blocks (from NN/g + Google "building for kids" guidance): one step at a time with a
// visible step bar, instructions as text AND voice from a friendly guide, and one huge button per step.
import Link from "next/link";
import { Icon } from "@/components/Icons";

export function StepBar({ step, labels }: { step: 0 | 1 | 2; labels: [string, string, string] }) {
  return (
    <div className="flex items-center gap-3">
      <Link href="/" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#E1D9C6] bg-[#FFFFFF] hover:bg-[#F3EEE2]" aria-label="Back to the path"><Icon name="x" className="h-5 w-5" /></Link>
      <ol className="flex flex-1 rounded-full bg-[#EFE9DB] p-1 text-sm sm:text-base">
        {labels.map((t, k) => (
          <li key={t} aria-current={k === step ? "step" : undefined}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-2 font-medium ${k === step ? "bg-[#FFFFFF] font-semibold text-[#1E4636]" : k < step ? "text-[#2E7D57]" : "text-[#5D6660]"}`}>
            {k < step && <Icon name="check" className="h-4 w-4" />}<span className="truncate">{t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Spoken instructions were removed on purpose: the guide shows text only, and the only voice in Jawd is the reciter. */
export function say(_text: string, _ar: boolean) {}

/** The Jawd guide: a quiet speech bubble with the instruction as text. */
export function Guide({ text, tone = "info" }: { text: string; ar: boolean; auto?: boolean; tone?: "info" | "good" | "bad" }) {
  const c = tone === "good" ? "border-[#C4D3C8] bg-[#E7EDE8]" : tone === "bad" ? "border-[#E8C4B9] bg-[#F8E9E4]" : "border-[#E4DDCB] bg-[#FFFFFF]";
  return (
    <div className="flex items-start gap-3">
      <span className="quran grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#1E4636] text-xl leading-none text-[#FBF8F1]">جود</span>
      <div className={`flex-1 rounded-2xl rounded-ss-sm border p-4 text-lg font-medium leading-snug text-[#1F2A24] ${c}`}>
        <p>{text}</p>
      </div>
    </div>
  );
}

/** One big, unmistakable action, icon + words, never words alone. */
export function BigButton({ onClick, icon, children, tone = "sun", disabled }: { onClick: () => void; icon: "play" | "mic" | "camera" | "check" | "sparkle"; children: React.ReactNode; tone?: "sun" | "pink" | "mint"; disabled?: boolean }) {
  const c = tone === "pink" ? "bg-[#B4442F] hover:bg-[#9A3826]" : tone === "mint" ? "bg-[#2E7D57] hover:bg-[#256847]" : "bg-[#1E4636] hover:bg-[#123024]";
  return (
    <button onClick={onClick} disabled={disabled} className={`flex min-h-[68px] w-full items-center justify-center gap-3 rounded-full px-6 text-xl font-semibold text-[#FBF8F1] transition active:scale-[.98] disabled:opacity-50 ${c}`}>
      <Icon name={icon} className="h-6 w-6" />{children}
    </button>
  );
}
