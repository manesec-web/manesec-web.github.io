import { describe, expect, it } from "vitest";
import {
  PARENT_THEME_COLORS,
  normalizeOpaqueColor,
  parseCssColor,
  rgbaToHex,
} from "./themeColor";

describe("PARENT_THEME_COLORS", () => {
  it("defines opaque light and dark hub colors", () => {
    expect(PARENT_THEME_COLORS).toEqual({
      light: "#f4f6fb",
      dark: "#0f131a",
    });
  });
});

describe("parseCssColor", () => {
  it("parses named keywords and 3/4/6/8-digit hex colors", () => {
    expect(parseCssColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseCssColor(" White ")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("BLACK")).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(parseCssColor("#abc")).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(parseCssColor("#f0f8")).toEqual({
      r: 255,
      g: 0,
      b: 255,
      a: 0x88 / 255,
    });
    expect(parseCssColor("#0f131a")).toEqual({ r: 15, g: 19, b: 26, a: 1 });
    expect(parseCssColor("#11223380")?.a).toBeCloseTo(128 / 255, 5);
  });

  it("parses legacy comma and CSS Color 4 space/slash rgb/rgba syntax", () => {
    expect(parseCssColor("rgb(15, 19, 26)")).toEqual({
      r: 15,
      g: 19,
      b: 26,
      a: 1,
    });
    expect(parseCssColor("rgba(244, 246, 251, 0.8)")).toEqual({
      r: 244,
      g: 246,
      b: 251,
      a: 0.8,
    });
    expect(parseCssColor("rgb(244 246 251 / 80%)")).toEqual({
      r: 244,
      g: 246,
      b: 251,
      a: 0.8,
    });
    expect(parseCssColor("rgb(100% 0% 50% / 0.5)")).toEqual({
      r: 255,
      g: 0,
      b: 127.5,
      a: 0.5,
    });
  });

  it("parses color(srgb ...) syntax", () => {
    const c = parseCssColor("color(srgb 0.2 0.4 0.8 / 0.5)");
    expect(c).not.toBeNull();
    expect(c!.r).toBeCloseTo(51, 4);
    expect(c!.g).toBeCloseTo(102, 4);
    expect(c!.b).toBeCloseTo(204, 4);
    expect(c!.a).toBe(0.5);
  });

  it("returns null for invalid inputs", () => {
    expect(parseCssColor("")).toBeNull();
    expect(parseCssColor("not-a-color")).toBeNull();
    expect(parseCssColor("#12")).toBeNull();
    expect(parseCssColor("#gggggg")).toBeNull();
    expect(parseCssColor("rgb(1, 2)")).toBeNull();
    expect(parseCssColor("rgb(NaN, 0, 0)")).toBeNull();
    expect(parseCssColor("color(display-p3 1 0 0)")).toBeNull();
  });
});

describe("rgbaToHex and normalizeOpaqueColor", () => {
  it("formats RGBA channels as lowercase hex", () => {
    expect(rgbaToHex({ r: 15, g: 19, b: 26, a: 1 })).toBe("#0f131a");
  });

  it("normalizes opaque colors and rejects translucent or invalid ones", () => {
    expect(normalizeOpaqueColor("#ABC")).toBe("#aabbcc");
    expect(normalizeOpaqueColor("rgb(244, 246, 251)")).toBe("#f4f6fb");
    expect(normalizeOpaqueColor("rgba(0, 0, 0, 0)")).toBeNull();
    expect(normalizeOpaqueColor("rgba(0, 0, 0, 0.5)")).toBeNull();
    expect(normalizeOpaqueColor("invalid")).toBeNull();
  });
});
