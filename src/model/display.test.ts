import { describe, expect, it } from "vitest";
import { firstGlyph, hostnameFor, swatchFor, titleSegments } from "./display";

describe("hostnameFor", () => {
  it("strips leading www. case-insensitively", () => {
    expect(hostnameFor("https://www.github.com/manesec-web")).toBe("github.com");
    expect(hostnameFor("https://WWW.Example.org/path")).toBe("example.org");
  });

  it("preserves non-www subdomains and handles paths/ports", () => {
    expect(hostnameFor("https://developer.mozilla.org/zh-CN/docs")).toBe(
      "developer.mozilla.org",
    );
    expect(hostnameFor("http://localhost:5173/test?q=1")).toBe("localhost");
  });

  it("returns empty string for invalid URLs", () => {
    expect(hostnameFor("not a url")).toBe("");
    expect(hostnameFor("")).toBe("");
  });
});

describe("firstGlyph", () => {
  it("returns the first Unicode code point", () => {
    expect(firstGlyph("GitHub")).toBe("G");
    expect(firstGlyph("大家の單詞")).toBe("大");
    expect(firstGlyph("🚀Launch")).toBe("🚀");
    expect(firstGlyph("")).toBe("");
  });
});

describe("swatchFor", () => {
  it("maps ids deterministically to --swatch-1..6", () => {
    const value = swatchFor("github");
    expect(value).toMatch(/^var\(--swatch-[1-6]\)$/);
    expect(swatchFor("github")).toBe(value);
  });
});

describe("titleSegments", () => {
  it("splits highlighted and non-highlighted segments", () => {
    expect(
      titleSegments("GitHub Pages", [{ field: "title", start: 0, end: 6 }]),
    ).toEqual([
      { text: "GitHub", highlight: true },
      { text: " Pages", highlight: false },
    ]);
  });

  it("returns full title when ranges are empty", () => {
    expect(titleSegments("MDN", [])).toEqual([
      { text: "MDN", highlight: false },
    ]);
  });
});
