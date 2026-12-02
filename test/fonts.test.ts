import { describe, expect, it } from "vitest";
import { matchFont, matchFonts, stripWeightAndStyle } from "../src/onboarding/match-fonts.js";

describe("font matching", () => {
  it("matches exact names case-insensitively and returns canonical spelling", () => {
    expect(matchFont("playfair display")).toMatchObject({ family: "Playfair Display", googleFonts: true });
  });

  it("strips weights and styles, including numeric weights", () => {
    expect(stripWeightAndStyle("Montserrat SemiBold Italic")).toBe("Montserrat");
    expect(stripWeightAndStyle("Inter 700")).toBe("Inter");
    expect(matchFont("Montserrat Bold")).toMatchObject({ family: "Montserrat", googleFonts: true });
  });

  it("knows the full Google Fonts catalogue, not a 104-font subset", () => {
    for (const f of ["Fraunces", "Work Sans", "Geist", "Space Grotesk", "DM Serif Display"]) {
      expect(matchFont(f).googleFonts, f).toBe(true);
    }
  });

  it("stops stripping at the first real family", () => {
    expect(matchFont("Roboto Condensed Bold").family).toBe("Roboto Condensed");
    expect(matchFont("Archivo Black Italic").family).toBe("Archivo Black");
    expect(matchFont("Fira Sans Extra Condensed Bold")).toMatchObject({ family: "Fira Sans Extra Condensed", googleFonts: true });
    expect(matchFont("Barlow Semi Condensed Medium")).toMatchObject({ family: "Barlow Semi Condensed", googleFonts: true });
  });

  it("reports non-Google fonts without a URL", () => {
    expect(matchFont("Helvetica Neue Bold")).toEqual({ input: "Helvetica Neue Bold", family: "Helvetica Neue", googleFonts: false });
  });

  it("collapses weights of one family into a single match", () => {
    const matches = matchFonts(["Montserrat Bold", "Montserrat Light", "Inter"]);
    expect(matches.map((m) => m.family)).toEqual(["Montserrat", "Inter"]);
  });
});
