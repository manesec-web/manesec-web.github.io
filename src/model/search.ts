import type {
  Catalog,
  Category,
  HighlightRange,
  LinkItem,
  ScoredItem,
  SearchGroup,
} from "./types";

export function normalize(value: unknown): string {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

interface FieldDef {
  weight: number;
}

const FIELDS: FieldDef[] = [
  { weight: 8 }, // title
  { weight: 5 }, // tags
  { weight: 4 }, // url
  { weight: 2 }, // description
  { weight: 1 }, // category title
];

function fieldStrings(item: LinkItem, category: Category): string[] {
  return [
    normalize(item.title),
    normalize(item.tags.join(" ")),
    normalize(item.url),
    normalize(item.description),
    normalize(category.title),
  ];
}

function isSubsequence(token: string, field: string): boolean {
  let i = 0;
  for (let j = 0; j < field.length && i < token.length; j++) {
    if (field[j] === token[i]) {
      i++;
    }
  }
  return i === token.length;
}

function tokenFieldScore(token: string, field: string, weight: number): number {
  if (field === token) return 100 * weight;
  if (field.startsWith(token)) return 70 * weight;
  if (field.includes(token)) return 40 * weight;
  if (token.length >= 2 && isSubsequence(token, field)) return 15 * weight;
  return 0;
}

/**
 * Find the normalized full query as a contiguous substring of the original
 * title. Comparison is per-character NFKC + lowercase; `start`/`end` are UTF-16
 * offsets into the original title, with `end` exclusive.
 */
export function findTitleRanges(title: string, rawQuery: string): HighlightRange[] {
  const q = normalize(rawQuery);
  if (!q) return [];

  // Map every normalized-title character back to the UTF-16 range of the
  // original code point that produced it. Whitespace runs collapse to a single
  // space mapped to the first whitespace character.
  const map: Array<[number, number]> = [];
  let norm = "";
  let offset = 0;
  let pendingSpace: number | null = null;

  const flushSpace = () => {
    if (pendingSpace !== null) {
      norm += " ";
      map.push([pendingSpace, pendingSpace + 1]);
      pendingSpace = null;
    }
  };

  for (const ch of title) {
    const nch = ch.normalize("NFKC").toLowerCase();
    if (nch === "") {
      offset += ch.length;
      continue;
    }
    if (/\s/.test(nch)) {
      if (pendingSpace === null) pendingSpace = offset;
      offset += ch.length;
      continue;
    }
    flushSpace();
    for (let k = 0; k < nch.length; k++) {
      norm += nch[k];
      map.push([offset, offset + ch.length]);
    }
    offset += ch.length;
  }

  const idx = norm.indexOf(q);
  if (idx === -1) return [];

  const start = map[idx][0];
  const end = map[idx + q.length - 1][1];
  return [{ field: "title", start, end }];
}

export function searchCatalog(catalog: Catalog, rawQuery: string): SearchGroup[] {
  const q = normalize(rawQuery);

  if (!q) {
    return catalog.categories
      .filter((category) => category.items.length > 0)
      .map((category) => ({
        id: category.id,
        title: category.title,
        items: category.items.map(
          (item): ScoredItem => ({ ...item, score: 0, ranges: [] }),
        ),
      }));
  }

  const tokens = q.split(" ");
  const groups: SearchGroup[] = [];

  for (const category of catalog.categories) {
    const scored: ScoredItem[] = [];

    for (const item of category.items) {
      const fields = fieldStrings(item, category);
      let total = 0;
      let excluded = false;

      for (const token of tokens) {
        let best = 0;
        for (let i = 0; i < fields.length; i++) {
          const s = tokenFieldScore(token, fields[i], FIELDS[i].weight);
          if (s > best) best = s;
        }
        if (best === 0) {
          excluded = true;
          break;
        }
        total += best;
      }

      if (excluded) continue;

      if (normalize(item.title).includes(q)) {
        total += 20;
      }

      scored.push({
        ...item,
        score: total,
        ranges: findTitleRanges(item.title, rawQuery),
      });
    }

    if (scored.length > 0) {
      scored.sort((a, b) => b.score - a.score);
      groups.push({ id: category.id, title: category.title, items: scored });
    }
  }

  return groups;
}
