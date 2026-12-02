#!/usr/bin/env node
// Regenerates src/onboarding/google-fonts.json from the public Google Fonts metadata.
// Usage: node scripts/update-google-fonts.mjs
import { writeFile } from "node:fs/promises";

const res = await fetch("https://fonts.google.com/metadata/fonts");
if (!res.ok) throw new Error(`Google Fonts metadata request failed: ${res.status}`);
const text = (await res.text()).replace(/^\)\]\}'\s*/, "");
const data = JSON.parse(text);
const families = [...new Set(data.familyMetadataList.map((f) => f.family))].sort((a, b) =>
  a.localeCompare(b),
);
const out = new URL("../src/onboarding/google-fonts.json", import.meta.url);
await writeFile(out, JSON.stringify(families) + "\n");
console.log(`Wrote ${families.length} font families to ${out.pathname}`);
