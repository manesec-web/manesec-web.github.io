export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export const PARENT_THEME_COLORS: Record<"light" | "dark", string> = {
  light: "#f4f6fb",
  dark: "#0f131a",
};

export interface MetaElementLike {
  getAttribute(name: string): string | null;
}

export interface StyleLike {
  backgroundColor?: string;
  backgroundImage?: string;
  visibility?: string;
  opacity?: string;
  colorScheme?: string;
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ElementLike {
  tagName?: string;
  clientWidth?: number;
  clientHeight?: number;
  getAttribute?(name: string): string | null;
  getBoundingClientRect?(): RectLike;
}

export interface DocumentLike {
  documentElement?: ElementLike | null;
  body?: ElementLike | null;
  querySelectorAll?(
    selector: string,
  ): Iterable<MetaElementLike> | ArrayLike<MetaElementLike>;
  elementsFromPoint?(x: number, y: number): ElementLike[];
}

export interface WindowLike {
  innerWidth?: number;
  innerHeight?: number;
  getComputedStyle?(el: ElementLike): StyleLike;
  matchMedia?(query: string): { matches: boolean };
}

const SKIP_ELEMENT_TAGS = new Set([
  "HTML",
  "BODY",
  "IMG",
  "SVG",
  "CANVAS",
  "VIDEO",
  "IFRAME",
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseChannel(token: string, max = 255): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("%")) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct)) return null;
    return clamp((pct / 100) * max, 0, max);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return clamp(num, 0, max);
}

function parseAlpha(token: string | undefined): number | null {
  if (token === undefined) return 1;
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("%")) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct)) return null;
    return clamp(pct / 100, 0, 1);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return clamp(num, 0, 1);
}

function parseHexColor(raw: string): RGBA | null {
  const hex = raw.slice(1);
  if (!/^[0-9a-f]+$/i.test(hex)) return null;

  if (hex.length === 3 || hex.length === 4) {
    const r = Number.parseInt(hex[0] + hex[0], 16);
    const g = Number.parseInt(hex[1] + hex[1], 16);
    const b = Number.parseInt(hex[2] + hex[2], 16);
    const a = hex.length === 4 ? Number.parseInt(hex[3] + hex[3], 16) / 255 : 1;
    return { r, g, b, a };
  }

  if (hex.length === 6 || hex.length === 8) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const a =
      hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }

  return null;
}

function parseRgbFunction(body: string): RGBA | null {
  let colorPart = body;
  let alphaToken: string | undefined;

  if (body.includes("/")) {
    const slashParts = body.split("/");
    if (slashParts.length !== 2) return null;
    colorPart = slashParts[0];
    alphaToken = slashParts[1];
  }

  const tokens = colorPart.includes(",")
    ? colorPart.split(",").map((s) => s.trim())
    : colorPart.trim().split(/\s+/);

  if (alphaToken === undefined && tokens.length === 4) {
    alphaToken = tokens[3];
  } else if (tokens.length !== 3) {
    return null;
  }

  if (tokens.slice(0, 3).some((t) => !t)) return null;

  const r = parseChannel(tokens[0]);
  const g = parseChannel(tokens[1]);
  const b = parseChannel(tokens[2]);
  const a = parseAlpha(alphaToken);
  if (r === null || g === null || b === null || a === null) return null;

  return { r, g, b, a };
}

function parseColorSrgbFunction(body: string): RGBA | null {
  const match = body.match(/^srgb\s+(.+)$/i);
  if (!match) return null;

  const slashParts = match[1].split("/");
  if (slashParts.length > 2) return null;

  const channels = slashParts[0].trim().split(/\s+/);
  if (channels.length !== 3) return null;

  const parseUnit = (token: string): number | null => {
    const trimmed = token.trim();
    if (!trimmed) return null;
    if (trimmed.endsWith("%")) {
      const pct = Number(trimmed.slice(0, -1));
      if (!Number.isFinite(pct)) return null;
      return clamp((pct / 100) * 255, 0, 255);
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return null;
    return clamp(num * 255, 0, 255);
  };

  const r = parseUnit(channels[0]);
  const g = parseUnit(channels[1]);
  const b = parseUnit(channels[2]);
  const a = parseAlpha(slashParts[1]);
  if (r === null || g === null || b === null || a === null) return null;

  return { r, g, b, a };
}

export function parseCssColor(input: string): RGBA | null {
  if (typeof input !== "string") return null;
  const normalized = input.trim().toLowerCase();
  if (!normalized) return null;

  if (normalized === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (normalized === "white") return { r: 255, g: 255, b: 255, a: 1 };
  if (normalized === "black") return { r: 0, g: 0, b: 0, a: 1 };

  if (normalized.startsWith("#")) {
    return parseHexColor(normalized);
  }

  const rgbMatch = normalized.match(/^rgba?\((.+)\)$/);
  if (rgbMatch) {
    return parseRgbFunction(rgbMatch[1]);
  }

  const colorMatch = normalized.match(/^color\((.+)\)$/);
  if (colorMatch) {
    return parseColorSrgbFunction(colorMatch[1]);
  }

  return null;
}

export function compositeRgba(fg: RGBA, bg: RGBA): RGBA {
  const outAlpha = fg.a + bg.a * (1 - fg.a);
  if (outAlpha <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / outAlpha,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / outAlpha,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / outAlpha,
    a: clamp(outAlpha, 0, 1),
  };
}

function byteToHex(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
}

export function rgbaToHex(color: RGBA): string {
  return `#${byteToHex(color.r)}${byteToHex(color.g)}${byteToHex(color.b)}`;
}

export function normalizeOpaqueColor(
  input: string,
  backdrop?: RGBA,
): string | null {
  const parsed = parseCssColor(input);
  if (!parsed || parsed.a <= 0) return null;
  if (parsed.a >= 0.999) {
    return rgbaToHex(parsed);
  }
  if (backdrop && backdrop.a > 0) {
    return rgbaToHex(compositeRgba(parsed, backdrop));
  }
  return null;
}

export function resolveColorSchemeFromHex(hex: string): "light" | "dark" {
  const parsed = parseCssColor(hex);
  if (!parsed) return "light";
  const luminance =
    (0.2126 * parsed.r + 0.7152 * parsed.g + 0.0722 * parsed.b) / 255;
  return luminance < 0.5 ? "dark" : "light";
}

export function chooseThemeColor(options: {
  metaColor: string | null;
  sampledColor: string | null;
  hasTopBackgroundImage?: boolean;
  preferMeta?: boolean;
}): string | null {
  const { metaColor, sampledColor, hasTopBackgroundImage, preferMeta } =
    options;
  if (metaColor) {
    if (preferMeta || hasTopBackgroundImage || !sampledColor) {
      return metaColor;
    }
    if (
      resolveColorSchemeFromHex(metaColor) ===
      resolveColorSchemeFromHex(sampledColor)
    ) {
      return metaColor;
    }
    return sampledColor;
  }
  return sampledColor;
}

export function readMetaThemeColor(
  doc: DocumentLike,
  matchMedia?: (query: string) => { matches: boolean },
  backdrop?: RGBA,
): string | null {
  const nodes = doc.querySelectorAll?.("meta[name]");
  if (!nodes) return null;

  for (const node of Array.from(nodes)) {
    const name = node.getAttribute("name")?.trim().toLowerCase();
    if (name !== "theme-color") continue;

    const media = node.getAttribute("media")?.trim();
    if (media && matchMedia) {
      try {
        if (!matchMedia(media).matches) continue;
      } catch {
        continue;
      }
    }

    const content = node.getAttribute("content") ?? "";
    const color = normalizeOpaqueColor(content, backdrop);
    if (color) return color;
  }

  return null;
}

function getFallbackCanvas(win: WindowLike, doc: DocumentLike): RGBA {
  const root = doc.documentElement;
  const schemeRaw =
    (root ? win.getComputedStyle?.(root).colorScheme : "") ?? "";
  const tokens = schemeRaw.toLowerCase().split(/\s+/).filter(Boolean);
  const mentionsDark = tokens.includes("dark");
  const mentionsLight = tokens.includes("light");

  let useDark = false;
  if (mentionsDark && !mentionsLight) {
    useDark = true;
  } else if (mentionsDark && mentionsLight) {
    try {
      useDark = Boolean(win.matchMedia?.("(prefers-color-scheme: dark)").matches);
    } catch {
      useDark = false;
    }
  }

  return useDark
    ? { r: 18, g: 18, b: 18, a: 1 }
    : { r: 255, g: 255, b: 255, a: 1 };
}

function compositeElementBg(
  base: RGBA,
  el: ElementLike | null | undefined,
  win: WindowLike,
): RGBA {
  if (!el) return base;
  const bgRaw = win.getComputedStyle?.(el).backgroundColor;
  if (!bgRaw) return base;
  const parsed = parseCssColor(bgRaw);
  if (!parsed || parsed.a <= 0) return base;
  return compositeRgba(parsed, base);
}

export function detectDocumentThemeColor(
  win: WindowLike,
  doc: DocumentLike,
  options?: { preferMeta?: boolean },
): string | null {
  const fallbackCanvas = getFallbackCanvas(win, doc);
  let pageBg = compositeElementBg(fallbackCanvas, doc.documentElement, win);
  pageBg = compositeElementBg(pageBg, doc.body, win);

  let topColor = pageBg;
  let hasTopBackgroundImage = false;

  const width = win.innerWidth || doc.documentElement?.clientWidth || 0;
  const height = win.innerHeight || doc.documentElement?.clientHeight || 0;

  if (doc.elementsFromPoint && width > 0 && height > 0) {
    const x = Math.floor(width / 2);
    const y = Math.min(8, Math.max(1, Math.floor(height / 4)));
    let stack: ElementLike[] = [];
    try {
      stack = doc.elementsFromPoint(x, y);
    } catch {
      stack = [];
    }

    for (let i = stack.length - 1; i >= 0; i -= 1) {
      const el = stack[i];
      const tag = el.tagName?.toUpperCase() ?? "";
      if (SKIP_ELEMENT_TAGS.has(tag)) continue;

      const rect = el.getBoundingClientRect?.();
      if (!rect || rect.width < width * 0.5 || rect.height < 16 || rect.top > 8) {
        continue;
      }

      const style = win.getComputedStyle?.(el);
      if (!style) continue;
      if (style.visibility === "hidden") continue;

      const opacity =
        style.opacity !== undefined && style.opacity !== ""
          ? Number(style.opacity)
          : 1;
      if (!Number.isFinite(opacity) || opacity <= 0) continue;

      const bg = style.backgroundColor
        ? parseCssColor(style.backgroundColor)
        : null;
      const hasBgImg =
        Boolean(style.backgroundImage) && style.backgroundImage !== "none";

      if (hasBgImg && (!bg || bg.a <= 0)) {
        hasTopBackgroundImage = true;
        continue;
      }

      if (bg && bg.a > 0) {
        const effective: RGBA = {
          r: bg.r,
          g: bg.g,
          b: bg.b,
          a: clamp(bg.a * opacity, 0, 1),
        };
        topColor = compositeRgba(effective, topColor);
      }
    }
  }

  const sampledColor = rgbaToHex(topColor);
  const matchMedia = win.matchMedia ? win.matchMedia.bind(win) : undefined;
  const metaColor = readMetaThemeColor(doc, matchMedia, pageBg);

  return chooseThemeColor({
    metaColor,
    sampledColor,
    hasTopBackgroundImage,
    preferMeta: options?.preferMeta,
  });
}

export function readParentThemeColor(theme: "light" | "dark"): string {
  try {
    if (typeof document !== "undefined" && typeof getComputedStyle === "function") {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(
        "--bg",
      );
      const normalized = normalizeOpaqueColor(raw);
      if (normalized) return normalized;
    }
  } catch {
    // Ignore restricted style lookup and fall back to static tokens.
  }
  return PARENT_THEME_COLORS[theme];
}

export function applyDocumentThemeColor(
  color: string,
  options?: { colorScheme?: "light" | "dark" | null },
): void {
  const normalized = normalizeOpaqueColor(color);
  if (!normalized) return;

  try {
    if (typeof document === "undefined" || !document.head) return;

    if (options && "colorScheme" in options) {
      if (options.colorScheme === "light" || options.colorScheme === "dark") {
        document.documentElement.style.colorScheme = options.colorScheme;
      } else if (options.colorScheme === null) {
        document.documentElement.style.colorScheme = "";
      }
    }

    const existing = Array.from(
      document.head.querySelectorAll('meta[name="theme-color"]'),
    );
    if (
      existing.length === 1 &&
      existing[0].getAttribute("content")?.trim().toLowerCase() === normalized
    ) {
      return;
    }

    const fresh = document.createElement("meta");
    fresh.setAttribute("name", "theme-color");
    fresh.setAttribute("content", normalized);

    if (existing.length > 0 && existing[0].parentNode) {
      existing[0].parentNode.insertBefore(fresh, existing[0]);
    } else {
      document.head.appendChild(fresh);
    }

    for (const node of existing) {
      node.remove();
    }
  } catch {
    // Ignore DOM mutation errors in non-browser contexts.
  }
}
