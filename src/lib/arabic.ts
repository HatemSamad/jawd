/**
 * Normalizes Arabic text for fuzzy recitation matching.
 * Ported verbatim from legacy js/globals.js normalizeArabic.
 */
export function normalizeArabic(text: string): string {
  if (!text) return "";
  return text
    .replace(/[ً-ٰٟۖ-ۭ]/g, "") // strip harakat & tajweed signs
    .replace(/[إأآء]/g, "ا") // unify alef forms
    .replace(/ة/g, "ه") // ta marbuta → ha
    .replace(/ى/g, "ي") // alef maqsura → ya
    .replace(/ؤ/g, "و") // waw hamza → waw
    .replace(/ئ/g, "ي") // ya hamza → ya
    .replace(/[^ء-ي\s]/g, "") // drop non-letters
    .replace(/\s+/g, " ")
    .trim();
}
