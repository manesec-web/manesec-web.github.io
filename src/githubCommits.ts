import {
  buildChangelogEntries,
  mergeChangelogEntries,
  parseGitHubRepo,
  PER_REPO_COMMIT_LIMIT,
  TOTAL_CHANGELOG_LIMIT,
  type GitHubRepoRef,
  type RawGitHubCommit,
} from "./model/changelog";
import type { Catalog, ChangelogEntry, LinkItem } from "./model/types";

export interface FetchCommitsOptions {
  token?: string;
  perRepo?: number;
  totalLimit?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  onWarn?: (message: string) => void;
}

const MAX_CONCURRENCY = 5;

function buildCommitsApiUrl(ref: GitHubRepoRef, perRepo: number): string {
  const base = `https://api.github.com/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/commits?per_page=${perRepo}`;
  return ref.branch ? `${base}&sha=${encodeURIComponent(ref.branch)}` : base;
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, {
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRepoCommits(
  item: LinkItem,
  ref: GitHubRepoRef,
  options: {
    token: string;
    perRepo: number;
    timeoutMs: number;
    fetchFn: typeof fetch;
    onWarn: (message: string) => void;
  },
): Promise<ChangelogEntry[]> {
  const repoLabel = `${ref.owner}/${ref.repo}`;
  const url = buildCommitsApiUrl(ref, options.perRepo);
  const baseHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "manesec-web-nav-build",
  };

  try {
    let response = await fetchWithTimeout(
      options.fetchFn,
      url,
      options.token
        ? { ...baseHeaders, Authorization: `Bearer ${options.token}` }
        : baseHeaders,
      options.timeoutMs,
    );

    if (
      options.token &&
      (response.status === 401 || response.status === 403)
    ) {
      response = await fetchWithTimeout(
        options.fetchFn,
        url,
        baseHeaders,
        options.timeoutMs,
      );
    }

    if (!response.ok) {
      options.onWarn(
        `获取 GitHub commit 失败 (${repoLabel}): HTTP ${response.status}`,
      );
      return [];
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      options.onWarn(
        `获取 GitHub commit 失败 (${repoLabel}): 响应不是数组`,
      );
      return [];
    }

    return buildChangelogEntries(item, payload as RawGitHubCommit[], ref);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    options.onWarn(`获取 GitHub commit 失败 (${repoLabel}): ${detail}`);
    return [];
  }
}

export async function fetchCatalogCommits(
  catalog: Catalog,
  options: FetchCommitsOptions = {},
): Promise<ChangelogEntry[]> {
  const perRepo = options.perRepo ?? PER_REPO_COMMIT_LIMIT;
  const totalLimit = options.totalLimit ?? TOTAL_CHANGELOG_LIMIT;
  const timeoutMs = options.timeoutMs ?? 10000;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const onWarn = options.onWarn ?? ((msg: string) => console.warn(msg));
  const token = (options.token ?? "").trim();

  if (!fetchFn) {
    return [];
  }

  const targets: Array<{ item: LinkItem; ref: GitHubRepoRef }> = [];
  for (const category of catalog.categories) {
    for (const item of category.items) {
      const ref = parseGitHubRepo(item);
      if (ref) {
        targets.push({ item, ref });
      }
    }
  }

  if (targets.length === 0) {
    return [];
  }

  const allEntries: ChangelogEntry[] = [];
  let cursor = 0;
  const workerCount = Math.min(MAX_CONCURRENCY, targets.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < targets.length) {
        const index = cursor++;
        const { item, ref } = targets[index];
        const entries = await fetchRepoCommits(item, ref, {
          token,
          perRepo,
          timeoutMs,
          fetchFn,
          onWarn,
        });
        allEntries.push(...entries);
      }
    }),
  );

  return mergeChangelogEntries(allEntries, totalLimit);
}
