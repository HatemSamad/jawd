// The 17 makharij (articulation points) per Ibn al-Jazari, grouped in 5 areas.
// x,y are suggested positions on a 400x400 side-view diagram with the face looking LEFT
// (lips near x≈60, throat near x≈280, nasal cavity across the top).

export type Area = "jawf" | "halq" | "lisan" | "shafatan" | "khayshum";
type L = { en: string; ar: string };

export const AREAS: Record<Area, { name: L; color: string }> = {
  jawf: { name: { en: "Empty space (Jawf)", ar: "الجوف" }, color: "#7c9a92" },
  halq: { name: { en: "Throat (Halq)", ar: "الحلق" }, color: "#c0703c" },
  lisan: { name: { en: "Tongue (Lisan)", ar: "اللسان" }, color: "#1f6f5c" },
  shafatan: { name: { en: "Lips (Shafatan)", ar: "الشفتان" }, color: "#b8465c" },
  khayshum: { name: { en: "Nose (Khayshum)", ar: "الخيشوم" }, color: "#6b5bb5" },
};

export type Makhraj = {
  id: number;
  area: Area;
  letters: string;
  name: L;
  desc: L;
  x: number;
  y: number;
  practice?: string; // mirror level id
};

export const MAKHARIJ: Makhraj[] = [
  { id: 1, area: "jawf", letters: "ا و ي", x: 170, y: 245, practice: "open",
    name: { en: "The empty space", ar: "الجوف" },
    desc: { en: "Madd letters flow out of the open space of the mouth and throat. No point is touched.", ar: "تخرج حروف المد من فراغ الفم والحلق دون اعتماد على مخرج محقق." } },
  { id: 2, area: "halq", letters: "ء ه", x: 285, y: 330,
    name: { en: "Deepest throat", ar: "أقصى الحلق" },
    desc: { en: "The part of the throat closest to the chest.", ar: "أبعد الحلق مما يلي الصدر." } },
  { id: 3, area: "halq", letters: "ع ح", x: 282, y: 295,
    name: { en: "Middle throat", ar: "وسط الحلق" },
    desc: { en: "The middle of the throat.", ar: "وسط الحلق." } },
  { id: 4, area: "halq", letters: "غ خ", x: 275, y: 260,
    name: { en: "Top of throat", ar: "أدنى الحلق" },
    desc: { en: "The part of the throat closest to the mouth.", ar: "أقرب الحلق إلى الفم." } },
  { id: 5, area: "lisan", letters: "ق", x: 240, y: 215,
    name: { en: "Back of tongue (Qaf)", ar: "أقصى اللسان (القاف)" },
    desc: { en: "The deepest part of the tongue rises to the soft palate.", ar: "أقصى اللسان مع ما يحاذيه من الحنك الأعلى (اللحمي)." } },
  { id: 6, area: "lisan", letters: "ك", x: 222, y: 208,
    name: { en: "Back of tongue (Kaf)", ar: "أقصى اللسان (الكاف)" },
    desc: { en: "Slightly closer to the mouth than Qaf.", ar: "أسفل من مخرج القاف قليلًا إلى جهة الفم." } },
  { id: 7, area: "lisan", letters: "ج ش ي", x: 180, y: 198,
    name: { en: "Middle of tongue", ar: "وسط اللسان" },
    desc: { en: "The middle of the tongue touches the hard palate above it.", ar: "وسط اللسان مع ما يحاذيه من الحنك الأعلى." } },
  { id: 8, area: "lisan", letters: "ض", x: 160, y: 222,
    name: { en: "Side of tongue (Dad)", ar: "حافة اللسان (الضاد)" },
    desc: { en: "One or both sides of the tongue press the upper molars.", ar: "إحدى حافتي اللسان أو كلتاهما مع ما يحاذيها من الأضراس العليا." } },
  { id: 9, area: "lisan", letters: "ل", x: 128, y: 205,
    name: { en: "Front edge of tongue (Lam)", ar: "أدنى حافة اللسان (اللام)" },
    desc: { en: "The front edges of the tongue touch the gums of the upper front teeth.", ar: "أدنى حافتي اللسان إلى منتهى طرفه مع لثة الأسنان العليا." } },
  { id: 10, area: "lisan", letters: "ن", x: 112, y: 210,
    name: { en: "Tip of tongue (Nun)", ar: "طرف اللسان (النون)" },
    desc: { en: "Tip of the tongue, just under the Lam point.", ar: "طرف اللسان تحت مخرج اللام قليلًا." } },
  { id: 11, area: "lisan", letters: "ر", x: 120, y: 196,
    name: { en: "Tip of tongue (Ra)", ar: "طرف اللسان (الراء)" },
    desc: { en: "Tip and top of the tongue, close to the Nun point.", ar: "طرف اللسان مع ظهره قريبًا من مخرج النون." } },
  { id: 12, area: "lisan", letters: "ط د ت", x: 98, y: 202,
    name: { en: "Tip to upper teeth roots", ar: "طرف اللسان وأصول الثنايا العليا" },
    desc: { en: "Tip of the tongue against the roots of the two upper front teeth.", ar: "طرف اللسان مع أصول الثنايا العليا." } },
  { id: 13, area: "lisan", letters: "ص ز س", x: 92, y: 238,
    name: { en: "Whistling letters", ar: "حروف الصفير" },
    desc: { en: "Tip of the tongue near the lower front teeth, air whistles through.", ar: "طرف اللسان مع ما فوق الثنايا السفلى، مع صفير." } },
  { id: 14, area: "lisan", letters: "ظ ذ ث", x: 80, y: 218,
    name: { en: "Tip to upper teeth edges", ar: "طرف اللسان وأطراف الثنايا العليا" },
    desc: { en: "Tip of the tongue touches the edges of the upper front teeth; the tongue shows slightly.", ar: "طرف اللسان مع أطراف الثنايا العليا." } },
  { id: 15, area: "shafatan", letters: "ف", x: 66, y: 232, practice: "fa",
    name: { en: "Lower lip and upper teeth", ar: "باطن الشفة السفلى وأطراف الثنايا العليا" },
    desc: { en: "Inside of the lower lip touches the edges of the upper front teeth.", ar: "باطن الشفة السفلى مع أطراف الثنايا العليا." } },
  { id: 16, area: "shafatan", letters: "و ب م", x: 52, y: 222, practice: "close",
    name: { en: "Both lips", ar: "الشفتان" },
    desc: { en: "Ba and Meem close the lips; Waw rounds them without closing.", ar: "بانطباق الشفتين للباء والميم، وانفتاحهما مع الاستدارة للواو." } },
  { id: 17, area: "khayshum", letters: "نّ مّ", x: 150, y: 140,
    name: { en: "Nasal cavity (Ghunnah)", ar: "الخيشوم (الغنة)" },
    desc: { en: "The nasal sound (ghunnah) of Nun and Meem comes from the nose.", ar: "تخرج منه الغنة في النون والميم." } },
];
