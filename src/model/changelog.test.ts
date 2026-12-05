import { describe, expect, it } from "vitest";
import {
  buildChangelogEntries,
  formatCommitDate,
  mergeChangelogEntries,
  normalizeCommitMessage,
  parseChangelog,
  parseGitHubRepo,
} from "./changelog";
import type { ChangelogEntry, LinkItem } from "./types";

function makeItem(overrides: Partial<LinkItem> = {}): LinkItem {
  return {
    id: "app",
    title: "App",
    url: "https://example.com/app",
    description: "desc",
    icon: "https://example.com/icon.png",
    tags: [],
    ...overrides,
  };
}

describe("parseGitHubRepo", () => {
  it("parses commitLog with simple and nested branches", () => {
    expect(
      parseGitHubRepo({
        commitLog: "https://github.com/manesec-web/vocab/commits/main",
      }),
    ).toEqual({ owner: "manesec-web", repo: "vocab", branch: "main" });

    expect(
      parseGitHubRepo({
        commitLog: "https://github.com/manesec-web/vocab/commits/release/v1",
      }),
    ).toEqual({ owner: "manesec-web", repo: "vocab", branch: "release/v1" });
  });

  it("parses commitLog without branch, github repo URL, .git suffix, www, and /tree/dev", () => {
    expect(
      parseGitHubRepo({
        commitLog: "https://github.com/manesec-web/vocab/commits",
      }),
    ).toEqual({ owner: "manesec-web", repo: "vocab" });

    expect(
      parseGitHubRepo({
        github: "https://github.com/manesec-web/vocab.git",
      }),
    ).toEqual({ owner: "manesec-web", repo: "vocab" });

    expect(
      parseGitHubRepo({
        github: "https://www.github.com/manesec-web/vocab/tree/dev",
      }),
    ).toEqual({ owner: "manesec-web", repo: "vocab", branch: "dev" });
  });

  it("returns null for non-GitHub, invalid, or owner-only URLs", () => {
    expect(
      parseGitHubRepo({
        commitLog: "https://gitlab.com/user/repo/commits/main",
        github: "not-a-url",
      }),
    ).toBeNull();

    expect(
      parseGitHubRepo({
        github: "https://github.com/only-owner",
      }),
    ).toBeNull();

    expect(
      parseGitHubRepo({
        commitLog: "javascript:alert(1)",
      }),
    ).toBeNull();
  });
});

describe("normalizeCommitMessage", () => {
  it("normalizes CRLF, trims whitespace, and collapses excessive blank lines", () => {
    const raw = "  feat: add changelog\r\n\r\n\r\n\r\nbody line  \r\n ";
    expect(normalizeCommitMessage(raw)).toBe(
      "feat: add changelog\n\nbody line",
    );
  });
});

describe("buildChangelogEntries & mergeChangelogEntries", () => {
  it("maps valid commits, skips invalid entries, falls back to constructed commitUrl, and sorts newest-first", () => {
    const itemA = makeItem({
      id: "a",
      title: "Repo A",
      github: "https://github.com/org/repo-a",
      commitLog: "https://github.com/org/repo-a/commits/main",
      badge: "  Beta  ",
    });
    const itemB = makeItem({
      id: "b",
      title: "Repo B",
      icon: "",
      commitLog: "https://github.com/org/repo-b/commits/main",
      badge: "   ",
    });

    const entriesA = buildChangelogEntries(
      itemA,
      [
        {
          sha: "1111111",
          html_url: "https://github.com/org/repo-a/commit/1111111",
          commit: {
            message: "older commit",
            author: { date: "2026-11-01T10:00:00Z" },
          },
        },
        {
          sha: "",
          commit: {
            message: "missing sha",
            author: { date: "2026-11-02T10:00:00Z" },
          },
        },
        {
          sha: "2222222",
          commit: {
            message: "   ",
            author: { date: "2026-11-02T10:00:00Z" },
          },
        },
      ],
      { owner: "org", repo: "repo-a", branch: "main" },
    );

    const entriesB = buildChangelogEntries(
      itemB,
      [
        {
          sha: "3333333",
          commit: {
            message: "newest commit\r\n\r\n\r\ndetails",
            committer: { date: "2026-11-05T12:30:00Z" },
          },
        },
        {
          sha: "4444444",
          commit: {
            message: "bad date",
            author: { date: "not-a-date" },
          },
        },
      ],
      { owner: "org", repo: "repo-b", branch: "main" },
    );

    expect(entriesA).toHaveLength(1);
    expect(entriesA[0].badge).toBe("Beta");
    expect(entriesB).toHaveLength(1);
    expect("badge" in entriesB[0]).toBe(false);
    expect(entriesB[0].commitUrl).toBe(
      "https://github.com/org/repo-b/commit/3333333",
    );
    expect(entriesB[0].message).toBe("newest commit\n\ndetails");

    const merged = mergeChangelogEntries([...entriesA, ...entriesB], 1);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("b:3333333");
  });
});

describe("formatCommitDate", () => {
  it("formats valid ISO timestamp as YYYY-MM-DD HH:mm and keeps invalid input", () => {
    const iso = "2026-11-29T04:05:00Z";
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    const expected = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    expect(formatCommitDate(iso)).toBe(expected);
    expect(formatCommitDate("invalid-date")).toBe("invalid-date");
  });
});

describe("parseChangelog", () => {
  it("accepts valid entries, rejects javascript URLs and malformed entries, and returns [] on non-array", () => {
    expect(parseChangelog("not-array")).toEqual([]);

    const validEntry: ChangelogEntry = {
      id: "a:111",
      itemId: "a",
      title: "Repo A",
      url: "https://example.com/a",
      icon: "",
      github: "https://github.com/org/a",
      badge: "Beta",
      commitUrl: "https://github.com/org/a/commit/111",
      sha: "111",
      date: "2026-11-20T08:00:00Z",
      message: "init",
    };

    const olderValid: ChangelogEntry = {
      id: "b:222",
      itemId: "b",
      title: "Repo B",
      url: "https://example.com/b",
      icon: "",
      commitUrl: "https://github.com/org/b/commit/222",
      sha: "222",
      date: "2026-11-10T08:00:00Z",
      message: "first",
    };

    const badUrl = { ...validEntry, id: "bad:1", url: "javascript:alert(1)" };
    const badCommitUrl = {
      ...validEntry,
      id: "bad:2",
      commitUrl: "ftp://example.com",
    };
    const badGithub = {
      ...validEntry,
      id: "bad:3",
      github: "javascript:alert(1)",
    };
    const badBadge = {
      ...validEntry,
      id: "bad:4",
      badge: 123,
    };

    const parsed = parseChangelog([
      olderValid,
      badUrl,
      validEntry,
      badCommitUrl,
      badGithub,
      badBadge,
      null,
      123,
    ]);

    expect(parsed.map((e) => e.id)).toEqual(["a:111", "b:222"]);
    expect(parsed[0].badge).toBe("Beta");
    expect("badge" in parsed[1]).toBe(false);
  });
});
