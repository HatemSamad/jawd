// Al-Fatiha with QPC Hafs tajweed markup (from the Tajweed project), split into words and rule-coloured segments.
import RAW from "./fatiha-tajweed.json";

const CLS: Record<string, string> = {
  ham_wasl: "tj-silent", laam_shamsiyah: "tj-silent", slnt: "tj-silent",
  madda_normal: "tj-madd-normal", madda_permissible: "tj-madd-sep",
  madda_obligatory: "tj-madd-conn", madda_obligatory_mottasel: "tj-madd-conn", madda_obligatory_monfasel: "tj-madd-conn",
  madda_necessary: "tj-madd-nec",
  ghunnah: "tj-ghunna", idgham_ghunnah: "tj-ghunna", idgham_shafawi: "tj-ghunna", ikhafa: "tj-ghunna", ikhafa_shafawi: "tj-ghunna", iqlab: "tj-ghunna",
  qalaqah: "tj-qalqala",
};
export type Seg = { t: string; c?: string };
export type Word = { key: string; segs: Seg[]; plain: string; end?: number };

const parse = (html: string): Seg[] => {
  const out: Seg[] = []; const re = /<rule class=['"]?([a-z_]+)['"]?>(.*?)<\/rule>/g; let i = 0, m;
  while ((m = re.exec(html))) { if (m.index > i) out.push({ t: html.slice(i, m.index) }); out.push({ t: m[2], c: CLS[m[1]] }); i = re.lastIndex; }
  if (i < html.length) out.push({ t: html.slice(i) });
  return out;
};

export const AYAT: Word[][] = Array.from({ length: 7 }, (_, a) =>
  Object.entries(RAW as Record<string, string>)
    .filter(([k]) => k.startsWith(`1:${a + 1}:`))
    .sort((x, y) => +x[0].split(":")[2] - +y[0].split(":")[2])
    .map(([key, html]) => {
      const segs = parse(html); const plain = segs.map((s) => s.t).join("");
      return /^[\u0660-\u0669]+$/.test(plain) ? { key, segs, plain, end: a + 1 } : { key, segs, plain };
    }),
);

export const LEGEND = [
  { c: "tj-madd-normal", en: "Natural madd · 2", ar: "مدّ طبيعي ٢" },
  { c: "tj-madd-sep", en: "Madd at a stop · 2/4/6", ar: "مدّ عارض ٢/٤/٦" },
  { c: "tj-madd-nec", en: "Necessary madd · 6", ar: "مدّ لازم ٦" },
  { c: "tj-silent", en: "Silent letter", ar: "حرف لا يُنطق" },
];

// What Jawd checks in each ayah (index 0 = ayah 1)
export const SPECIAL: Record<number, { kind: "lazim" | "tabii"; word: string }> = {
  3: { kind: "tabii", word: "مَٰلِكِ" },
  6: { kind: "lazim", word: "ٱلضَّآلِّينَ" },
};
