import type { ChangelogEntry, LinkItem } from "./types";

export const PER_REPO_COMMIT_LIMIT = 5;
export const TOTAL_CHANGELOG_LIMIT = 10;

export interface GitHubRepoRef {
  owner: string;
  repo: string;
  branch?: string;
}

export interface RawGitHubCommit {
  sha?: string;
  html_url?: string;
  commit?: {
    message?: string;
    author?: { date?: string } | null;
    committer?: { date?: string } | null;
  } | null;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseGitHubUrl(raw: string): GitHubRepoRef | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    return null;
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, "");
  if (!owner || !repo) {
    return null;
  }

  if (
    segments.length >= 4 &&
    (segments[2] === "commits" || segments[2] === "tree")
  ) {
    const branch = segments.slice(3).join("/");
    if (branch) {
      return { owner, repo, branch };
    }
  }

  return { owner, repo };
}

export function parseGitHubRepo(
  item: Pick<LinkItem, "commitLog" | "github">,
): GitHubRepoRef | null {
  if (typeof item.commitLog === "string") {
    const fromCommitLog = parseGitHubUrl(item.commitLog);
    if (fromCommitLog) return fromCommitLog;
  }
  if (typeof item.github === "string") {
    const fromGithub = parseGitHubUrl(item.github);
    if (fromGithub) return fromGithub;
  }
  return null;
}

export function normalizeCommitMessage(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .trim()
    .replace(/\n{3,}/g, "\n\n");
}

function resolveCommitUrl(
  rawUrl: unknown,
  sha: string,
  item: Pick<LinkItem, "commitLog">,
  repoRef?: GitHubRepoRef,
): string | null {
  if (typeof rawUrl === "string" && isHttpUrl(rawUrl.trim())) {
    return rawUrl.trim();
  }
  if (repoRef) {
    return `https://github.com/${encodeURIComponent(repoRef.owner)}/${encodeURIComponent(repoRef.repo)}/commit/${encodeURIComponent(sha)}`;
  }
  if (typeof item.commitLog === "string" && isHttpUrl(item.commitLog.trim())) {
    return item.commitLog.trim();
  }
  return null;
}

export function buildChangelogEntries(
  item: LinkItem,
  commits: RawGitHubCommit[],
  repoRef?: GitHubRepoRef,
): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  for (const raw of commits) {
    if (!raw || typeof raw !== "object") continue;

    const sha = typeof raw.sha === "string" ? raw.sha.trim() : "";
    if (!sha) continue;

    const rawDate =
      raw.commit?.author?.date ?? raw.commit?.committer?.date ?? "";
    const date = typeof rawDate === "string" ? rawDate.trim() : "";
    if (!date || Number.isNaN(Date.parse(date))) continue;

    const rawMessage =
      typeof raw.commit?.message === "string" ? raw.commit.message : "";
    const message = normalizeCommitMessage(rawMessage);
    if (!message) continue;

    const commitUrl = resolveCommitUrl(raw.html_url, sha, item, repoRef);
    if (!commitUrl) continue;

    const github =
      typeof item.github === "string" && isHttpUrl(item.github.trim())
        ? item.github.trim()
        : undefined;

    const badge =
      typeof item.badge === "string" && item.badge.trim() !== ""
        ? item.badge.trim()
        : undefined;

    entries.push({
      id: `${item.id}:${sha}`,
      itemId: item.id,
      title: item.title,
      url: item.url,
      icon: item.icon,
      ...(github ? { github } : {}),
      ...(badge ? { badge } : {}),
      commitUrl,
      sha,
      date,
      message,
    });
  }
  return entries;
}

export function mergeChangelogEntries(
  entries: ChangelogEntry[],
  limit = TOTAL_CHANGELOG_LIMIT,
): ChangelogEntry[] {
  const maxItems = Math.max(0, limit);
  const sorted = [...entries].sort((a, b) => {
    const tb = Date.parse(b.date);
    const ta = Date.parse(a.date);
    if (Number.isNaN(tb) && Number.isNaN(ta)) return 0;
    if (Number.isNaN(tb)) return -1;
    if (Number.isNaN(ta)) return 1;
    return tb - ta;
  });
  return sorted.slice(0, maxItems);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatCommitDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseChangelog(raw: unknown): ChangelogEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const valid: ChangelogEntry[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    const rec = item as Record<string, unknown>;
    if (
      !nonEmptyString(rec.id) ||
      !nonEmptyString(rec.itemId) ||
      !nonEmptyString(rec.title) ||
      !nonEmptyString(rec.sha) ||
      !nonEmptyString(rec.date) ||
      Number.isNaN(Date.parse(rec.date)) ||
      !nonEmptyString(rec.message) ||
      typeof rec.icon !== "string" ||
      !nonEmptyString(rec.url) ||
      !isHttpUrl(rec.url.trim()) ||
      !nonEmptyString(rec.commitUrl) ||
      !isHttpUrl(rec.commitUrl.trim())
    ) {
      continue;
    }

    let github: string | undefined;
    if (rec.github !== undefined) {
      if (typeof rec.github !== "string") continue;
      const g = rec.github.trim();
      if (g !== "") {
        if (!isHttpUrl(g)) continue;
        github = g;
      }
    }

    let badge: string | undefined;
    if (rec.badge !== undefined) {
      if (typeof rec.badge !== "string") continue;
      const b = rec.badge.trim();
      if (b !== "") {
        badge = b;
      }
    }

    valid.push({
      id: rec.id,
      itemId: rec.itemId,
      title: rec.title,
      url: rec.url.trim(),
      icon: rec.icon,
      ...(github ? { github } : {}),
      ...(badge ? { badge } : {}),
      commitUrl: rec.commitUrl.trim(),
      sha: rec.sha,
      date: rec.date,
      message: rec.message,
    });
  }
  return mergeChangelogEntries(valid, valid.length);
}
