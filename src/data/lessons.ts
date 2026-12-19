import AYAT from "./ayat.json";

export type L = { en: string; ar: string };
export type Feature = "jawOpen" | "pucker" | "spread" | "lipGap" | "rollLower" | "tuck";
export type Cond = { f: Feature; min?: number; max?: number; hint: L };
export type Shape = "open" | "round" | "spread" | "close" | "fa" | "ishmam";

type Base = { id: string; unit: string; title: L; how: L; icon: string };
export type MirrorLevel = Base & {
  kind: "mirror"; shape: Shape; letter: string; conds: Cond[]; holdMs: number; silent?: boolean; hiss?: boolean; ayah?: string; say?: string;
};
export type Rule = "madd" | "ghunnah" | "qalqalah" | "waqf";
export type ReciteLevel = Base & {
  kind: "recite"; rule: Rule; ayat: string[]; focus: string; target?: number[]; expectedPauses?: number;
};
export type Level = MirrorLevel | ReciteLevel;

export const ayah = (ref: string) => (AYAT as Record<string, string>)[ref] ?? "";
export const audioUrl = (ref: string) => {
  const [s, a] = ref.split(":").map(Number);
  return `https://everyayah.com/data/Husary_128kbps/${String(s).padStart(3, "0")}${String(a).padStart(3, "0")}.mp3`;
};

const H = {
  openJaw: { en: "Open your jaw a bit more", ar: "افتح فكّك أكثر قليلًا" },
  lessJaw: { en: "Close your jaw a little", ar: "قلّل فتح الفك قليلًا" },
  round: { en: "Round your lips forward, like a small circle", ar: "ضمّ شفتيك للأمام كدائرة صغيرة" },
  noRound: { en: "Relax your lips, don't round them", ar: "أرخِ شفتيك ولا تضمّهما" },
  spread: { en: "Stretch your lips sideways, like a gentle smile", ar: "مدّ شفتيك للجانبين كابتسامة خفيفة" },
  close: { en: "Press both lips fully together", ar: "أطبق شفتيك تمامًا" },
  bite: { en: "Rest your lower lip under your upper teeth", ar: "ضع باطن الشفة السفلى تحت الأسنان العليا" },
};

export const UNITS: { id: string; title: L; desc: L; color: string; lip: string; glyph: string }[] = [
  { id: "shapes", title: { en: "Mouth shapes", ar: "أشكال الفم" }, desc: { en: "Train your lips with the camera", ar: "درّب شفتيك بالكاميرا" }, color: "#ff4fa0", lip: "#a3175a", glyph: "و" },
  { id: "madd", title: { en: "Madd: stretching", ar: "المدّ" }, desc: { en: "Hold vowels for the right number of counts", ar: "مدّ الحروف بعدد الحركات الصحيح" }, color: "#ff8a3d", lip: "#a84a0c", glyph: "آ" },
  { id: "nasal", title: { en: "Ghunnah & Qalqalah", ar: "الغنّة والقلقلة" }, desc: { en: "Nasal hum and the echo bounce", ar: "صوت الأنف وارتداد الصوت" }, color: "#14b89a", lip: "#08685a", glyph: "نّ" },
  { id: "waqf", title: { en: "Waqf: stopping", ar: "الوقف" }, desc: { en: "Stop in the right places", ar: "قف في المواضع الصحيحة" }, color: "#2f9cf4", lip: "#1456a3", glyph: "ۘ" },
  { id: "ishmam", title: { en: "Boss: Ishmam", ar: "التحدي: الإشمام" }, desc: { en: "The silent lip rounding in Surah Yusuf", ar: "ضمّ الشفتين بلا صوت في سورة يوسف" }, color: "#f5a524", lip: "#9a5a00", glyph: "۫" },
];

export const LEVELS: Level[] = [
  { id: "open", unit: "shapes", kind: "mirror", shape: "open", letter: "ا", icon: "ا", holdMs: 1500,
    title: { en: "Alif: open", ar: "الألف: الفتح" },
    how: { en: "Say a long \"aa\" (آ). Your jaw drops open and your lips stay relaxed.", ar: "انطق «آ» ممدودة. ينفتح الفك وتبقى الشفتان مرتخيتين." },
    conds: [{ f: "jawOpen", min: 0.28, hint: H.openJaw }, { f: "pucker", max: 0.45, hint: H.noRound }] },
  { id: "round", unit: "shapes", kind: "mirror", shape: "round", letter: "و", icon: "و", holdMs: 1500,
    title: { en: "Waw: round", ar: "الواو: الضم" },
    how: { en: "Say a long \"oo\" (أُو). Push your lips forward into a small circle.", ar: "انطق «أُو» ممدودة. ضمّ شفتيك للأمام كدائرة صغيرة." },
    conds: [{ f: "pucker", min: 0.4, hint: H.round }, { f: "jawOpen", max: 0.45, hint: H.lessJaw }] },
  { id: "spread", unit: "shapes", kind: "mirror", shape: "spread", letter: "ي", icon: "ي", holdMs: 1500,
    title: { en: "Ya: spread", ar: "الياء: الكسر" },
    how: { en: "Say a long \"ee\" (إِي). Your lips stretch sideways and the jaw lowers only a little.", ar: "انطق «إِي» ممدودة. تنبسط الشفتان للجانبين وينخفض الفك قليلًا." },
    conds: [{ f: "spread", min: 0.22, hint: H.spread }, { f: "pucker", max: 0.3, hint: H.noRound }, { f: "jawOpen", max: 0.4, hint: H.lessJaw }] },
  { id: "close", unit: "shapes", kind: "mirror", shape: "close", letter: "م ب", icon: "م", holdMs: 1200,
    title: { en: "Meem & Ba: close", ar: "الميم والباء: الإطباق" },
    how: { en: "Hum \"mmm\". Both lips press fully together.", ar: "اهمس «مممم». تنطبق الشفتان تمامًا." },
    conds: [{ f: "lipGap", max: 0.035, hint: H.close }, { f: "jawOpen", max: 0.2, hint: H.lessJaw }] },
  { id: "fa", unit: "shapes", kind: "mirror", shape: "fa", letter: "ف", icon: "ف", holdMs: 700, hiss: true,
    title: { en: "Fa: lip to teeth", ar: "الفاء: الشفة والأسنان" },
    how: { en: "Rest the inside of your lower lip on your top teeth, then blow air: \"fffff\". The camera checks your lip and the mic listens for the hiss.", ar: "ضع باطن الشفة السفلى على أطراف الثنايا العليا ثم انفخ الهواء «ففففف». الكاميرا تتحقق من الشفة والمايك يسمع الهمس." },
    conds: [{ f: "tuck", min: 0.2, hint: H.bite }, { f: "jawOpen", max: 0.28, hint: H.lessJaw }, { f: "pucker", max: 0.5, hint: H.noRound }] },

  { id: "madd-tabii", unit: "madd", kind: "recite", rule: "madd", ayat: ["1:4"], focus: "مَـٰلِكِ", target: [2], icon: "٢",
    title: { en: "Natural madd: 2 counts", ar: "المدّ الطبيعي: حركتان" },
    how: { en: "Recite \"Maaliki\". Hold the \"aa\" for exactly 2 counts, no more, no less.", ar: "اقرأ «مَـٰلِكِ» وامدد الألف حركتين فقط." } },
  { id: "madd-arid", unit: "madd", kind: "recite", rule: "madd", ayat: ["1:3"], focus: "ٱلرَّحِيمِ", target: [2, 4, 6], icon: "٤",
    title: { en: "Madd at a stop: 2, 4 or 6", ar: "المدّ العارض للسكون" },
    how: { en: "Recite \"Ar-Raheem\" and stop. The \"ee\" can be 2, 4 or 6 counts. Pick one and keep it steady.", ar: "اقرأ «ٱلرَّحِيمِ» وقف عليها. يجوز مدّ الياء ٢ أو ٤ أو ٦ حركات." } },
  { id: "madd-lazim", unit: "madd", kind: "recite", rule: "madd", ayat: ["1:7"], focus: "وَلَا ٱلضَّآلِّينَ", target: [6], icon: "٦",
    title: { en: "Necessary madd: 6 counts", ar: "المدّ اللازم: ست حركات" },
    how: { en: "Recite \"wa lad-daaaalleen\". The \"aa\" before the shadda must be held a full 6 counts.", ar: "اقرأ «وَلَا ٱلضَّآلِّينَ» وامدد الألف قبل اللام المشددة ست حركات." } },
  { id: "ghunnah", unit: "nasal", kind: "recite", rule: "ghunnah", ayat: ["108:3"], focus: "إِنَّ", target: [2], icon: "نّ",
    title: { en: "Ghunnah: 2 counts", ar: "الغنّة: حركتان" },
    how: { en: "Recite \"Inna\". Hum the doubled nun through your nose for 2 counts.", ar: "اقرأ «إِنَّ» وأظهر غنّة النون المشددة حركتين من الخيشوم." } },
  { id: "qalqalah", unit: "nasal", kind: "recite", rule: "qalqalah", ayat: ["112:1"], focus: "أَحَدٌ", icon: "د",
    title: { en: "Qalqalah: the bounce", ar: "القلقلة الكبرى" },
    how: { en: "Recite \"Qul huwa Allahu ahad\" and stop on the dal with a clear echo-bounce.", ar: "اقرأ الآية وقف على الدال بسكون مع قلقلة واضحة." } },
  { id: "waqf", unit: "waqf", kind: "recite", rule: "waqf", ayat: ["112:1", "112:2", "112:3", "112:4"], focus: "ٱلصَّمَدُ", expectedPauses: 3, icon: "ۘ",
    title: { en: "Waqf: Surah Al-Ikhlas", ar: "الوقف: سورة الإخلاص" },
    how: { en: "Recite the whole surah. Stop briefly at the end of each ayah and nowhere else.", ar: "اقرأ السورة كاملة وقف عند نهاية كل آية فقط." } },

  { id: "ishmam", unit: "ishmam", kind: "mirror", shape: "ishmam", letter: "تَأْمَ۫نَّا", icon: "۫", holdMs: 300, silent: true, ayah: "12:11", say: "تَأْمَـ",
    title: { en: "Ishmam in تَأْمَ۫نَّا", ar: "الإشمام في تَأْمَ۫نَّا" },
    how: { en: "Say \"ta'ma…\", then round your lips silently (no sound!) as a sign of the hidden damma, then finish \"…nnaa\". The camera watches your lips while the mic checks you're silent.", ar: "انطق «تَأْمَـ» ثم ضمّ شفتيك بلا صوت إشارةً إلى الضمة، ثم أكمل «نَّا». الكاميرا تراقب الشفتين والمايك يتأكد من السكوت." },
    conds: [{ f: "pucker", min: 0.32, hint: H.round }] },
];

export const level = (id: string) => LEVELS.find((l) => l.id === id);
