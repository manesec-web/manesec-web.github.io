export type ThemePreference = "light" | "dark" | "system";

export type ViewMode = "icon" | "list";

export interface Setting {
  title: string;
  logo?: string;
  description: string;
  lang: string;
  defaultTheme: ThemePreference;
  defaultView: ViewMode;
  searchPlaceholder: string;
  gtmId?: string;
  gaMeasurementId?: string;
}

export interface LinkItem {
  id: string;
  title: string;
  url: string;
  description: string;
  icon: string;
  tags: string[];
  commitLog?: string;
  github?: string;
  badge?: string;
}

export interface Category {
  id: string;
  title: string;
  items: LinkItem[];
}

export interface Catalog {
  categories: Category[];
}

export interface HighlightRange {
  field: "title";
  start: number;
  end: number;
}

export interface ScoredItem extends LinkItem {
  score: number;
  ranges: HighlightRange[];
}

export interface SearchGroup {
  id: string;
  title: string;
  items: ScoredItem[];
}

export interface ChangelogEntry {
  id: string;
  itemId: string;
  title: string;
  url: string;
  icon: string;
  github?: string;
  badge?: string;
  commitUrl: string;
  sha: string;
  date: string;
  message: string;
}
