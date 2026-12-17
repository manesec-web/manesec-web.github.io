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

function byteToHex(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
}

export function rgbaToHex(color: RGBA): string {
  return `#${byteToHex(color.r)}${byteToHex(color.g)}${byteToHex(color.b)}`;
}

export function normalizeOpaqueColor(input: string): string | null {
  const parsed = parseCssColor(input);
  if (!parsed || parsed.a < 0.999) return null;
  return rgbaToHex(parsed);
}

export function readParentThemeColor(theme: "light" | "dark"): string {
  try {
    if (
      typeof document !== "undefined" &&
      typeof getComputedStyle === "function"
    ) {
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

export function applyDocumentThemeColor(color: string): void {
  const normalized = normalizeOpaqueColor(color);
  if (!normalized) return;

  try {
    if (typeof document === "undefined" || !document.head) return;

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
