import { describe, expect, it, vi } from "vitest";
import { fetchCatalogCommits } from "./githubCommits";
import type { Catalog } from "./model/types";

function makeResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("fetchCatalogCommits", () => {
  it("fetches multiple repos, passes sha branch query and headers, and sorts newest-first", async () => {
    const catalog: Catalog = {
      categories: [
        {
          id: "cat1",
          title: "Cat 1",
          items: [
            {
              id: "vocab",
              title: "Vocab",
              url: "https://example.com/vocab",
              description: "",
              icon: "",
              tags: [],
              commitLog: "https://github.com/manesec-web/vocab/commits/main",
              github: "https://github.com/manesec-web/vocab",
            },
            {
              id: "katsuyou",
              title: "Katsuyou",
              url: "https://example.com/katsuyou",
              description: "",
              icon: "",
              tags: [],
              github: "https://github.com/manesec-web/katsuyou",
            },
            {
              id: "no-github",
              title: "Plain",
              url: "https://example.com/plain",
              description: "",
              icon: "",
              tags: [],
            },
          ],
        },
      ],
    };

    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url, headers });

      if (url.includes("/vocab/commits")) {
        return makeResponse(200, [
          {
            sha: "aaa1111",
            html_url: "https://github.com/manesec-web/vocab/commit/aaa1111",
            commit: {
              message: "vocab older",
              author: { date: "2026-11-10T10:00:00Z" },
            },
          },
          {
            sha: "aaa2222",
            html_url: "https://github.com/manesec-web/vocab/commit/aaa2222",
            commit: {
              message: "vocab newest",
              author: { date: "2026-11-15T10:00:00Z" },
            },
          },
        ]);
      }

      return makeResponse(200, [
        {
          sha: "bbb1111",
          html_url: "https://github.com/manesec-web/katsuyou/commit/bbb1111",
          commit: {
            message: "katsuyou middle",
            author: { date: "2026-11-12T10:00:00Z" },
          },
        },
      ]);
    });

    const entries = await fetchCatalogCommits(catalog, {
      fetchFn: fetchMock as unknown as typeof fetch,
      perRepo: 5,
      totalLimit: 10,
    });

    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe(
      "https://api.github.com/repos/manesec-web/vocab/commits?per_page=5&sha=main",
    );
    expect(calls[0].headers.Accept).toBe("application/vnd.github+json");
    expect(calls[0].headers["User-Agent"]).toBeTruthy();
    expect(calls[1].url).toBe(
      "https://api.github.com/repos/manesec-web/katsuyou/commits?per_page=5",
    );

    expect(entries.map((e) => e.id)).toEqual([
      "vocab:aaa2222",
      "katsuyou:bbb1111",
      "vocab:aaa1111",
    ]);
  });

  it("sends Authorization when token is provided and retries without auth on 401/403", async () => {
    const catalog: Catalog = {
      categories: [
        {
          id: "cat",
          title: "Cat",
          items: [
            {
              id: "repo",
              title: "Repo",
              url: "https://example.com/repo",
              description: "",
              icon: "",
              tags: [],
              github: "https://github.com/org/repo",
            },
          ],
        },
      ],
    };

    const authHeaders: Array<string | undefined> = [];
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      authHeaders.push(headers.Authorization);
      if (headers.Authorization) {
        return makeResponse(403, { message: "Forbidden" });
      }
      return makeResponse(200, [
        {
          sha: "ccc1111",
          html_url: "https://github.com/org/repo/commit/ccc1111",
          commit: {
            message: "fallback success",
            author: { date: "2026-11-20T00:00:00Z" },
          },
        },
      ]);
    });

    const entries = await fetchCatalogCommits(catalog, {
      token: "secret-token",
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(authHeaders).toEqual(["Bearer secret-token", undefined]);
    expect(entries).toHaveLength(1);
    expect(entries[0].sha).toBe("ccc1111");
  });

  it("warns and continues when one repo fails with HTTP 500 or network error", async () => {
    const catalog: Catalog = {
      categories: [
        {
          id: "cat",
          title: "Cat",
          items: [
            {
              id: "bad-http",
              title: "Bad HTTP",
              url: "https://example.com/bad-http",
              description: "",
              icon: "",
              tags: [],
              github: "https://github.com/org/bad-http",
            },
            {
              id: "bad-net",
              title: "Bad Net",
              url: "https://example.com/bad-net",
              description: "",
              icon: "",
              tags: [],
              github: "https://github.com/org/bad-net",
            },
            {
              id: "good",
              title: "Good",
              url: "https://example.com/good",
              description: "",
              icon: "",
              tags: [],
              github: "https://github.com/org/good",
            },
          ],
        },
      ],
    };

    const warnings: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("bad-http")) {
        return makeResponse(500, { message: "Server error" });
      }
      if (url.includes("bad-net")) {
        throw new Error("network down");
      }
      return makeResponse(200, [
        {
          sha: "ddd1111",
          html_url: "https://github.com/org/good/commit/ddd1111",
          commit: {
            message: "ok commit",
            author: { date: "2026-11-25T10:00:00Z" },
          },
        },
      ]);
    });

    const entries = await fetchCatalogCommits(catalog, {
      fetchFn: fetchMock as unknown as typeof fetch,
      onWarn: (msg) => warnings.push(msg),
    });

    expect(warnings).toHaveLength(2);
    expect(warnings.some((w) => w.includes("org/bad-http") && w.includes("500"))).toBe(true);
    expect(warnings.some((w) => w.includes("org/bad-net") && w.includes("network down"))).toBe(true);
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe("good:ddd1111");
  });
});
