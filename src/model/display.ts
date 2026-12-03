import type { HighlightRange } from "./types";

export function firstGlyph(title: string): string {
  return Array.from(title)[0] ?? "";
}

export function hostnameFor(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function swatchFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  const n = (hash % 6) + 1;
  return `var(--swatch-${n})`;
}

export interface TitleSegment {
  text: string;
  highlight: boolean;
}

export function titleSegments(
  title: string,
  ranges: HighlightRange[],
): TitleSegment[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const segments: TitleSegment[] = [];
  let cursor = 0;
  for (const range of sorted) {
    if (range.start > cursor) {
      segments.push({ text: title.slice(cursor, range.start), highlight: false });
    }
    if (range.end > range.start) {
      segments.push({
        text: title.slice(range.start, range.end),
        highlight: true,
      });
    }
    cursor = Math.max(cursor, range.end);
  }
  if (cursor < title.length) {
    segments.push({ text: title.slice(cursor), highlight: false });
  }
  return segments.length > 0 ? segments : [{ text: title, highlight: false }];
}
