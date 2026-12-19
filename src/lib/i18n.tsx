"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "ar";
const DICT = {
  path: { en: "Path", ar: "المسار" },
  makharij: { en: "Makharij", ar: "المخارج" },
  tagline: { en: "Your AI tajweed coach. It sees your lips and hears your recitation.", ar: "مدرّبك الذكي للتجويد. يرى شفتيك ويسمع تلاوتك." },
  heroSub: { en: "Practise letters with the camera, recitation with the mic, and earn stars as you go.", ar: "تدرّب على الحروف بالكاميرا، وعلى التلاوة بالمايك، واجمع النجوم." },
  start: { en: "Start", ar: "ابدأ" },
  camera: { en: "Camera", ar: "كاميرا" },
  mic: { en: "Mic", ar: "مايك" },
  xp: { en: "XP", ar: "نقاط" },
  streak: { en: "day streak", ar: "أيام متتالية" },
  back: { en: "Back to path", ar: "العودة للمسار" },
  howTo: { en: "How to do it", ar: "طريقة الأداء" },
  startCam: { en: "Start camera", ar: "شغّل الكاميرا" },
  loadingModel: { en: "Loading face tracker…", ar: "جارٍ تحميل متتبّع الوجه…" },
  hold: { en: "Hold the shape", ar: "ثبّت الشكل" },
  great: { en: "Excellent! ما شاء الله", ar: "ممتاز! ما شاء الله" },
  tryAgain: { en: "Try again", ar: "أعد المحاولة" },
  next: { en: "Next level", ar: "المستوى التالي" },
  listen: { en: "Listen (Al-Husary)", ar: "استمع (الحصري)" },
  record: { en: "Record", ar: "سجّل" },
  stop: { en: "Stop", ar: "إيقاف" },
  quiet: { en: "Stay quiet for a second…", ar: "اصمت لثانية…" },
  recite: { en: "Recite now", ar: "اقرأ الآن" },
  analysing: { en: "Analysing…", ar: "جارٍ التحليل…" },
  tempo: { en: "Count speed", ar: "سرعة العدّ" },
  slow: { en: "Slow", ar: "بطيء" }, medium: { en: "Medium", ar: "متوسط" }, fast: { en: "Fast", ar: "سريع" },
  measured: { en: "What Jawd measured", ar: "ما قاسه جود" },
  coach: { en: "Coach", ar: "المدرّب" },
  words: { en: "Words", ar: "الكلمات" },
  missed: { en: "Missed or unclear", ar: "كلمات فائتة أو غير واضحة" },
  allWords: { en: "All words heard", ar: "سُمعت كل الكلمات" },
  noSR: { en: "Word check needs Chrome", ar: "فحص الكلمات يحتاج متصفح كروم" },
  silent: { en: "Silent", ar: "صامت" }, sound: { en: "Sound", ar: "صوت" },
  privacy: { en: "Video and audio are analysed on your device and never uploaded.", ar: "يُحلَّل الفيديو والصوت على جهازك ولا يُرفع أبدًا." },
  teacher: { en: "Jawd helps you practise. Always confirm with a qualified teacher.", ar: "جود يساعدك على التدرّب. تأكّد دائمًا مع معلّم مُجاز." },
  makharijTitle: { en: "Makharij map", ar: "خريطة المخارج" },
  makharijSub: { en: "The 17 points where Arabic letters are born. Tap a point.", ar: "المخارج السبعة عشر التي تخرج منها الحروف. اضغط على نقطة." },
  practise: { en: "Practise", ar: "تدرّب" },
  counts: { en: "counts", ar: "حركات" },
  pauses: { en: "pauses", ar: "وقفات" },
} as const;
export type Key = keyof typeof DICT;

const Ctx = createContext<{ lang: Lang; t: (k: Key) => string; dir: "ltr" | "rtl"; toggle: () => void }>({
  lang: "en", t: (k) => DICT[k].en, dir: "ltr", toggle: () => {},
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => { try { const s = localStorage.getItem("jawd-lang"); if (s === "ar" || s === "en") setLang(s); } catch {} }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("jawd-lang", lang); } catch {}
  }, [lang]);
  return (
    <Ctx.Provider value={{ lang, dir: lang === "ar" ? "rtl" : "ltr", t: (k) => DICT[k][lang], toggle: () => setLang((l) => (l === "en" ? "ar" : "en")) }}>
      {children}
    </Ctx.Provider>
  );
}
export const useLang = () => useContext(Ctx);
