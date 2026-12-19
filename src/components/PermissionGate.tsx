"use client";
// Friendly custom screen shown before the browser's camera/mic prompt, with an arrow pointing at the prompt.
import { useLang } from "@/lib/i18n";
import { Icon } from "@/components/Icons";

export type PermState = "ask" | "waiting" | "denied";
export default function PermissionGate({ kind, state, onAllow, compact }: { kind: "camera" | "mic" | "both"; state: PermState; onAllow: () => void; compact?: boolean }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const cam = kind !== "mic";
  const T = {
    title: cam ? (ar ? "دع جود يرى شفتيك!" : "Let Jawd see your lips!") : (ar ? "دع جود يسمع تلاوتك!" : "Let Jawd hear you recite!"),
    sub: cam ? (ar ? "يراقب جود شكل فمك ليتحقق من كل حرف، كمرآة تعطيك نصائح." : "Jawd watches your mouth shape to check each letter, like a mirror that gives tips.")
      : (ar ? "يستمع جود إلى المدود والغنّة والوقف ويخبرك كيف تتحسن." : "Jawd listens to your madd, ghunnah and stops, and tells you how to improve."),
    b: ar ? ["يبقى على جهازك ولا يُرفع", cam ? "نتحقق من الشفتين فقط" : "لا نحفظ أي تسجيل", "أوقفه في أي وقت"] : ["Stays on your device, never uploaded", cam ? "Only your lips are checked" : "Nothing is recorded or saved", "Turn it off any time"],
    btn: kind === "both" ? (ar ? "السماح بالكاميرا والمايك" : "Allow camera & mic") : cam ? (ar ? "السماح بالكاميرا" : "Allow camera") : (ar ? "السماح بالمايك" : "Allow microphone"),
    wait: ar ? "اضغط «سماح» في النافذة بالأعلى" : "Tap \"Allow\" in the pop-up up here",
    denied: ar ? "الوصول مرفوض. اضغط على أيقونة القفل بجانب عنوان الموقع، واسمح بالوصول، ثم أعد المحاولة." : "Access was blocked. Click the lock icon next to the site address, allow access, then try again.",
  };
  const arrow = state === "waiting" && (
    <div className="bob fixed start-4 top-20 z-50 flex items-center gap-2 rounded-2xl bg-white px-4 py-2 font-extrabold text-violet shadow-[0_5px_0_#c9b8ff]">
      <span className="text-2xl">{ar ? "↗" : "↖"}</span>{T.wait}
    </div>
  );
  if (compact) return (
    <div className="flex flex-wrap items-center gap-3 p-3">
      {arrow}
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-grape"><Icon name={cam ? "camera" : "mic"} className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1"><div className="font-extrabold">{T.title}</div><div className="text-sm text-lilac">{state === "denied" ? T.denied : T.b[0]}</div></div>
      <button onClick={onAllow} disabled={state === "waiting"} className="btn btn-sun">{T.btn}</button>
    </div>
  );
  return (
    <div className="relative flex flex-col items-center px-5 py-6 text-center">
      {state === "waiting" && (
        <div className="bob fixed start-4 top-20 z-50 flex items-center gap-2 rounded-2xl bg-white px-4 py-2 font-extrabold text-violet shadow-[0_5px_0_#c9b8ff]">
          <span className="text-2xl">{ar ? "↗" : "↖"}</span>{T.wait}
        </div>
      )}
      <svg viewBox="0 0 220 200" className="float h-48 w-52" aria-hidden>
        <circle cx="110" cy="100" r="92" fill="#ffffff14" /><circle cx="110" cy="100" r="70" fill="#ffffff10" />
        {cam ? (
          <g><rect x="48" y="62" width="124" height="88" rx="22" fill="#7c3aed" /><rect x="86" y="48" width="48" height="22" rx="8" fill="#7c3aed" />
            <circle cx="110" cy="106" r="32" fill="#fff" /><circle cx="110" cy="106" r="22" fill="#2a0b78" /><circle cx="102" cy="98" r="6" fill="#fff" />
            <path d="M96 116 q14 10 28 0" stroke="#ff4fa0" strokeWidth="4" fill="none" strokeLinecap="round" /></g>
        ) : (
          <g><rect x="84" y="36" width="52" height="86" rx="26" fill="#7c3aed" /><rect x="94" y="52" width="32" height="6" rx="3" fill="#c9b8ff" /><rect x="94" y="66" width="32" height="6" rx="3" fill="#c9b8ff" />
            <path d="M68 100 a42 42 0 0084 0 M110 142 v22 M88 166 h44" stroke="#c9b8ff" strokeWidth="7" fill="none" strokeLinecap="round" />
            {[0, 1, 2].map((i) => <path key={i} d={`M${160 + i * 12} ${80 - i * 6} q10 ${20 + i * 6} 0 ${40 + i * 12}`} stroke="#ffc83d" strokeWidth="4" fill="none" strokeLinecap="round" opacity={1 - i * 0.25} />)}</g>
        )}
        <path d="M186 32l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" fill="#ffc83d" /><path d="M30 150l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#ffc83d" />
      </svg>
      <img src="/logo.png" alt="" className="-mt-10 ms-36 h-14 w-14 rounded-2xl shadow-[0_5px_0_#2a0b78]" />
      <h2 className="mt-3 text-3xl font-extrabold leading-tight">{T.title}</h2>
      <p className="mt-2 max-w-sm text-lilac">{T.sub}</p>
      <ul className="mt-4 grid gap-2 text-start">
        {T.b.map((x) => <li key={x} className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-lg bg-mint text-night"><Icon name="check" className="h-4 w-4" /></span>{x}</li>)}
      </ul>
      {state === "denied" && <p className="mt-4 max-w-sm rounded-2xl bg-pink/20 p-3 text-sm font-semibold">{T.denied}</p>}
      <button onClick={onAllow} disabled={state === "waiting"} className="btn btn-sun mt-6 w-full max-w-xs text-lg">
        <Icon name={cam ? "camera" : "mic"} className="h-6 w-6" />{T.btn}
      </button>
    </div>
  );
}
