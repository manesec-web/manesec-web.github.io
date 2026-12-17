import { describe, expect, it } from "vitest";
import {
  chooseThemeColor,
  compositeRgba,
  detectDocumentThemeColor,
  normalizeOpaqueColor,
  parseCssColor,
  readMetaThemeColor,
  resolveColorSchemeFromHex,
  rgbaToHex,
  type DocumentLike,
  type ElementLike,
  type MetaElementLike,
  type StyleLike,
  type WindowLike,
} from "./themeColor";

function makeMeta(attrs: Record<string, string | null>): MetaElementLike {
  return {
    getAttribute(name: string): string | null {
      return Object.prototype.hasOwnProperty.call(attrs, name)
        ? attrs[name]
        : null;
    },
  };
}

interface MockElementSpec {
  tagName: string;
  style: StyleLike;
  rect?: { left: number; top: number; width: number; height: number };
  clientWidth?: number;
  clientHeight?: number;
}

function makeMockEnv(options: {
  metas?: MetaElementLike[];
  htmlStyle?: StyleLike;
  bodyStyle?: StyleLike;
  stackTopToBottom?: MockElementSpec[];
  width?: number;
  height?: number;
  prefersDark?: boolean;
}): { win: WindowLike; doc: DocumentLike } {
  const htmlEl: ElementLike = {
    tagName: "HTML",
    clientWidth: options.width ?? 390,
    clientHeight: options.height ?? 844,
  };
  const bodyEl: ElementLike = { tagName: "BODY" };

  const styleMap = new Map<ElementLike, StyleLike>();
  styleMap.set(htmlEl, options.htmlStyle ?? {});
  styleMap.set(bodyEl, options.bodyStyle ?? {});

  const stackEls: ElementLike[] = [];
  for (const spec of options.stackTopToBottom ?? []) {
    const el: ElementLike = {
      tagName: spec.tagName,
      getBoundingClientRect: () =>
        spec.rect ?? { left: 0, top: 0, width: options.width ?? 390, height: 56 },
    };
    styleMap.set(el, spec.style);
    stackEls.push(el);
  }
  stackEls.push(bodyEl, htmlEl);

  const doc: DocumentLike = {
    documentElement: htmlEl,
    body: bodyEl,
    querySelectorAll: (selector: string) =>
      selector === "meta[name]" ? (options.metas ?? []) : [],
    elementsFromPoint: () => stackEls,
  };

  const win: WindowLike = {
    innerWidth: options.width ?? 390,
    innerHeight: options.height ?? 844,
    getComputedStyle: (el: ElementLike) => styleMap.get(el) ?? {},
    matchMedia: (query: string) => ({
      matches:
        query.includes("dark") ? Boolean(options.prefersDark) : !options.prefersDark,
    }),
  };

  return { win, doc };
}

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

describe("compositeRgba, rgbaToHex, and normalizeOpaqueColor", () => {
  it("composites translucent foreground over opaque backdrop", () => {
    const result = compositeRgba(
      { r: 0, g: 0, b: 0, a: 0.5 },
      { r: 255, g: 255, b: 255, a: 1 },
    );
    expect(rgbaToHex(result)).toBe("#808080");
  });

  it("normalizes opaque colors and rejects translucent ones without backdrop", () => {
    expect(normalizeOpaqueColor("#ABC")).toBe("#aabbcc");
    expect(normalizeOpaqueColor("rgb(244, 246, 251)")).toBe("#f4f6fb");
    expect(normalizeOpaqueColor("rgba(0, 0, 0, 0)")).toBeNull();
    expect(normalizeOpaqueColor("rgba(0, 0, 0, 0.5)")).toBeNull();
    expect(
      normalizeOpaqueColor("rgba(0, 0, 0, 0.5)", { r: 255, g: 255, b: 255, a: 1 }),
    ).toBe("#808080");
  });
});

describe("resolveColorSchemeFromHex", () => {
  it("distinguishes light and dark colors by relative luminance", () => {
    expect(resolveColorSchemeFromHex("#ffffff")).toBe("light");
    expect(resolveColorSchemeFromHex("#f4f6fb")).toBe("light");
    expect(resolveColorSchemeFromHex("#0f131a")).toBe("dark");
    expect(resolveColorSchemeFromHex("#1e293b")).toBe("dark");
  });
});

describe("chooseThemeColor", () => {
  it("prefers meta when valid and polarity matches or when forced", () => {
    expect(
      chooseThemeColor({ metaColor: "#1d4ed8", sampledColor: "#0f172a" }),
    ).toBe("#1d4ed8");
    expect(
      chooseThemeColor({
        metaColor: "#ffffff",
        sampledColor: "#111827",
        hasTopBackgroundImage: true,
      }),
    ).toBe("#ffffff");
    expect(
      chooseThemeColor({
        metaColor: "#ffffff",
        sampledColor: "#111827",
        preferMeta: true,
      }),
    ).toBe("#ffffff");
  });

  it("falls back to sampledColor when static meta polarity disagrees with rendered page", () => {
    expect(
      chooseThemeColor({ metaColor: "#f8fafc", sampledColor: "#0f172a" }),
    ).toBe("#0f172a");
  });
});

describe("readMetaThemeColor", () => {
  it("selects matching media meta tag in DOM order and skips invalid entries", () => {
    const doc: DocumentLike = {
      querySelectorAll: () => [
        makeMeta({ name: "viewport", content: "width=device-width" }),
        makeMeta({ name: "theme-color", content: "not-valid" }),
        makeMeta({
          name: "theme-color",
          media: "(prefers-color-scheme: light)",
          content: "#f4f6fb",
        }),
        makeMeta({
          name: "theme-color",
          media: "(prefers-color-scheme: dark)",
          content: "#0f131a",
        }),
      ],
    };

    expect(
      readMetaThemeColor(doc, (q) => ({ matches: q.includes("dark") })),
    ).toBe("#0f131a");
    expect(
      readMetaThemeColor(doc, (q) => ({ matches: q.includes("light") })),
    ).toBe("#f4f6fb");
  });
});

describe("detectDocumentThemeColor", () => {
  it("composites translucent sticky header over body background", () => {
    const { win, doc } = makeMockEnv({
      bodyStyle: { backgroundColor: "rgb(255, 255, 255)" },
      stackTopToBottom: [
        {
          tagName: "HEADER",
          style: { backgroundColor: "rgba(15, 23, 42, 0.5)" },
        },
      ],
    });
    expect(detectDocumentThemeColor(win, doc)).toBe("#878b95");
  });

  it("uses rendered dark theme when static light meta disagrees", () => {
    const { win, doc } = makeMockEnv({
      metas: [makeMeta({ name: "theme-color", content: "#ffffff" })],
      htmlStyle: { backgroundColor: "#0f172a" },
      bodyStyle: { backgroundColor: "transparent" },
    });
    expect(detectDocumentThemeColor(win, doc)).toBe("#0f172a");
  });

  it("ignores thin 2px progress bars and small badges at top edge", () => {
    const { win, doc } = makeMockEnv({
      bodyStyle: { backgroundColor: "#f1f5f9" },
      stackTopToBottom: [
        {
          tagName: "DIV",
          rect: { left: 0, top: 0, width: 390, height: 2 },
          style: { backgroundColor: "#ff0000" },
        },
        {
          tagName: "SPAN",
          rect: { left: 160, top: 4, width: 70, height: 24 },
          style: { backgroundColor: "#00ff00" },
        },
      ],
    });
    expect(detectDocumentThemeColor(win, doc)).toBe("#f1f5f9");
  });

  it("keeps meta color when top header uses background-image gradient", () => {
    const { win, doc } = makeMockEnv({
      metas: [makeMeta({ name: "theme-color", content: "#1e40af" })],
      bodyStyle: { backgroundColor: "#ffffff" },
      stackTopToBottom: [
        {
          tagName: "HEADER",
          style: {
            backgroundColor: "rgba(0, 0, 0, 0)",
            backgroundImage: "linear-gradient(90deg, #1e40af, #3b82f6)",
          },
        },
      ],
    });
    expect(detectDocumentThemeColor(win, doc)).toBe("#1e40af");
  });

  it("respects html colorScheme when html and body backgrounds are transparent", () => {
    const dark = makeMockEnv({
      htmlStyle: { colorScheme: "dark", backgroundColor: "transparent" },
      bodyStyle: { backgroundColor: "transparent" },
    });
    expect(detectDocumentThemeColor(dark.win, dark.doc)).toBe("#121212");

    const light = makeMockEnv({
      htmlStyle: { colorScheme: "light", backgroundColor: "transparent" },
      bodyStyle: { backgroundColor: "transparent" },
    });
    expect(detectDocumentThemeColor(light.win, light.doc)).toBe("#ffffff");
  });
});
