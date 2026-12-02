import googleFonts from "./google-fonts.json" with { type: "json" };

export interface FontMatch {
  /** The name as it appeared in the source material. */
  input: string;
  /** Canonical family name (Google Fonts spelling when matched, otherwise the stripped input). */
  family: string;
  googleFonts: boolean;
  url?: string;
}

const WEIGHT_STYLE_TOKENS = [
  "extra light", "ultra light", "semi bold", "demi bold", "extra bold", "ultra bold",
  "thin", "hairline", "extralight", "ultralight", "light", "book", "regular", "normal",
  "medium", "semibold", "demibold", "bold", "extrabold", "ultrabold", "black", "heavy",
  "italic", "oblique", "condensed", "expanded", "narrow", "variable",
].sort((a, b) => b.length - a.length);

const LOOKUP = new Map<string, string>((googleFonts as string[]).map((f) => [f.toLowerCase(), f]));

/** "Montserrat SemiBold Italic" → "Montserrat"; also strips numeric weights like "Inter 700". */
export function stripWeightAndStyle(name: string): string {
  let current = name.trim().replace(/\s+/g, " ");
  for (let next = stripOne(current); next !== current; next = stripOne(current)) current = next;
  return current;
}

/**
 * Strip one trailing weight/style token at a time and stop at the first name that is
 * a real family — so "Roboto Condensed Bold" → "Roboto Condensed", not "Roboto".
 */
function findFamily(name: string): string | undefined {
  let current = name.trim().replace(/\s+/g, " ");
  for (;;) {
    const hit = LOOKUP.get(current.toLowerCase());
    if (hit) return hit;
    const next = stripOne(current);
    if (next === current) return undefined;
    current = next;
  }
}

function stripOne(name: string): string {
  const lower = name.toLowerCase();
  const numeric = lower.match(/\s+\d{3}$/);
  if (numeric) return name.slice(0, name.length - numeric[0].length);
  for (const token of WEIGHT_STYLE_TOKENS) {
    if (lower.endsWith(` ${token}`)) return name.slice(0, name.length - token.length - 1).trimEnd();
  }
  return name;
}

export function matchFont(name: string): FontMatch {
  const cleaned = name.trim().replace(/^["']|["']$/g, "");
  const stripped = stripWeightAndStyle(cleaned);
  const canonical = findFamily(cleaned);
  if (canonical) {
    return {
      input: name,
      family: canonical,
      googleFonts: true,
      url: `https://fonts.google.com/specimen/${canonical.replace(/ /g, "+")}`,
    };
  }
  return { input: name, family: stripped || cleaned, googleFonts: false };
}

/** Match a list of font names, collapsing weights of the same family into one entry. */
export function matchFonts(names: string[]): FontMatch[] {
  const byFamily = new Map<string, FontMatch>();
  for (const name of names) {
    if (!name.trim()) continue;
    const match = matchFont(name);
    const key = match.family.toLowerCase();
    if (!byFamily.has(key)) byFamily.set(key, match);
  }
  return [...byFamily.values()];
}
