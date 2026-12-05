import { describe, expect, it } from "vitest";
import type { Catalog, LinkItem } from "./types";
import { searchCatalog } from "./search";
import { validateCatalog, validateSetting } from "./validate";

function item(
  id: string,
  title: string,
  url = "https://example.com",
  description = "",
  tags: string[] = [],
): LinkItem {
  return { id, title, url, description, icon: "", tags };
}

const catalog: Catalog = {
  categories: [
    {
      id: "tools",
      title: "工具类",
      items: [
        item("github", "GitHub", "https://github.com", "代码托管", ["代码", "git"]),
        item("mdn", "MDN", "https://developer.mozilla.org", "Web 文档", ["文档", "web"]),
        item("gitdocs", "Git 教程", "https://example.com/git", "git 使用教程", []),
        item("vercel", "Vercel", "https://vercel.com", "前端部署平台", ["部署"]),
      ],
    },
    {
      id: "read",
      title: "阅读",
      items: [
        item("wikipedia", "维基百科", "https://zh.wikipedia.org", "开放百科", ["百科"]),
      ],
    },
  ],
};

describe("searchCatalog", () => {
  it("空查询保持分类顺序和条目顺序", () => {
    const groups = searchCatalog(catalog, "   ");
    expect(groups.map((g) => g.id)).toEqual(["tools", "read"]);
    expect(groups[0].items.map((i) => i.id)).toEqual([
      "github",
      "mdn",
      "gitdocs",
      "vercel",
    ]);
    expect(groups.every((g) => g.items.every((i) => i.score === 0))).toBe(true);
    expect(groups.every((g) => g.items.every((i) => i.ranges.length === 0))).toBe(
      true,
    );
  });

  it("git 命中标题 GitHub，且排在只在简介里含 git 的条目前面", () => {
    const groups = searchCatalog(catalog, "git");
    const tools = groups.find((g) => g.id === "tools")!;
    const githubIdx = tools.items.findIndex((i) => i.id === "github");
    const gitdocsIdx = tools.items.findIndex((i) => i.id === "gitdocs");
    expect(githubIdx).toBeGreaterThanOrEqual(0);
    expect(gitdocsIdx).toBeGreaterThanOrEqual(0);
    expect(githubIdx).toBeLessThan(gitdocsIdx);
  });

  it("github.com 命中网址", () => {
    const groups = searchCatalog(catalog, "github.com");
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toContain("github");
  });

  it("标签「文档」命中带该标签的条目", () => {
    const groups = searchCatalog(catalog, "文档");
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toContain("mdn");
  });

  it("查询「工具类」命中该分类下全部条目，不命中其他分类", () => {
    const groups = searchCatalog(catalog, "工具类");
    expect(groups.map((g) => g.id)).toEqual(["tools"]);
    expect(groups[0].items.map((i) => i.id)).toEqual([
      "github",
      "mdn",
      "gitdocs",
      "vercel",
    ]);
  });

  it("两个 token 是与关系：没有条目同时满足时结果为空", () => {
    const groups = searchCatalog(catalog, "github 文档");
    expect(groups).toEqual([]);
  });

  it("大小写不敏感：MDN 与 mdn 结果相同", () => {
    const upper = searchCatalog(catalog, "MDN");
    const lower = searchCatalog(catalog, "mdn");
    expect(upper).toEqual(lower);
  });

  it("无命中时返回空数组", () => {
    expect(searchCatalog(catalog, "zzzzzz")).toEqual([]);
  });

  it("标题里能形成连续子串时 ranges 落在原始标题上", () => {
    const groups = searchCatalog(catalog, "Hub");
    const github = groups
      .flatMap((g) => g.items)
      .find((i) => i.id === "github")!;
    expect(github.ranges).toEqual([{ field: "title", start: 3, end: 6 }]);

    const full = searchCatalog(catalog, "GitHub");
    const g2 = full.flatMap((g) => g.items).find((i) => i.id === "github")!;
    expect(g2.ranges).toEqual([{ field: "title", start: 0, end: 6 }]);
  });

  it("searchCatalog 在空查询与非空查询中保留 commitLog 和 github 字段", () => {
    const withActions: Catalog = {
      categories: [
        {
          id: "tools",
          title: "工具类",
          items: [
            {
              ...item("mdn", "MDN", "https://developer.mozilla.org", "Web 文档", [
                "文档",
              ]),
              commitLog: "https://github.com/mdn/content/commits/main",
              github: "https://github.com/mdn/content",
            },
          ],
        },
      ],
    };

    const emptyRes = searchCatalog(withActions, "");
    expect(emptyRes[0].items[0].commitLog).toBe(
      "https://github.com/mdn/content/commits/main",
    );
    expect(emptyRes[0].items[0].github).toBe("https://github.com/mdn/content");

    const queryRes = searchCatalog(withActions, "mdn");
    expect(queryRes[0].items[0].commitLog).toBe(
      "https://github.com/mdn/content/commits/main",
    );
    expect(queryRes[0].items[0].github).toBe("https://github.com/mdn/content");
  });

  it("searchCatalog 在空查询与非空查询中保留 badge 字段", () => {
    const withBadge: Catalog = {
      categories: [
        {
          id: "tools",
          title: "工具类",
          items: [
            {
              ...item("mdn", "MDN", "https://developer.mozilla.org", "Web 文档", [
                "文档",
              ]),
              badge: "Beta",
            },
          ],
        },
      ],
    };

    const emptyRes = searchCatalog(withBadge, "");
    expect(emptyRes[0].items[0].badge).toBe("Beta");

    const queryRes = searchCatalog(withBadge, "mdn");
    expect(queryRes[0].items[0].badge).toBe("Beta");
  });
});

describe("validateCatalog", () => {
  it("坏的 url 产生错误", () => {
    const bad = {
      categories: [
        {
          id: "a",
          title: "A",
          items: [
            {
              id: "x",
              title: "X",
              url: "javascript:alert(1)",
              description: "",
              icon: "",
              tags: [],
            },
          ],
        },
      ],
    };
    const errors = validateCatalog(bad);
    expect(errors.some((e) => e.includes("url"))).toBe(true);
  });

  it("重复 id 产生错误", () => {
    const dup = {
      categories: [
        {
          id: "a",
          title: "A",
          items: [
            {
              id: "x",
              title: "X",
              url: "https://example.com",
              description: "",
              icon: "",
              tags: [],
            },
            {
              id: "x",
              title: "Y",
              url: "https://example.org",
              description: "",
              icon: "",
              tags: [],
            },
          ],
        },
      ],
    };
    const errors = validateCatalog(dup);
    expect(errors.some((e) => e.includes("重复"))).toBe(true);
  });

  it("合法数据无错误", () => {
    expect(validateCatalog(catalog)).toEqual([]);
  });

  it("接受合法的可选 commitLog 与 github 字段及空字符串", () => {
    const valid = {
      categories: [
        {
          id: "a",
          title: "A",
          items: [
            {
              id: "x",
              title: "X",
              url: "https://example.com",
              description: "",
              icon: "",
              tags: [],
              commitLog: "https://github.com/example/repo/commits/main",
              github: "https://github.com/example/repo",
            },
            {
              id: "y",
              title: "Y",
              url: "https://example.org",
              description: "",
              icon: "",
              tags: [],
              commitLog: "",
              github: "",
            },
          ],
        },
      ],
    };
    expect(validateCatalog(valid)).toEqual([]);
  });

  it("非法的 commitLog 或 github 字段产生错误", () => {
    const bad = {
      categories: [
        {
          id: "a",
          title: "A",
          items: [
            {
              id: "x",
              title: "X",
              url: "https://example.com",
              description: "",
              icon: "",
              tags: [],
              commitLog: "javascript:alert(1)",
              github: "ftp://example.com/repo",
            },
            {
              id: "y",
              title: "Y",
              url: "https://example.org",
              description: "",
              icon: "",
              tags: [],
              github: 123,
            },
          ],
        },
      ],
    };
    const errors = validateCatalog(bad);
    expect(errors.some((e) => e.includes("commitLog"))).toBe(true);
    expect(errors.some((e) => e.includes("github"))).toBe(true);
  });

  it("接受合法的可选 badge 字符串及空字符串，拒绝非字符串 badge", () => {
    const valid = {
      categories: [
        {
          id: "a",
          title: "A",
          items: [
            {
              id: "x",
              title: "X",
              url: "https://example.com",
              description: "",
              icon: "",
              tags: [],
              badge: "Beta",
            },
            {
              id: "y",
              title: "Y",
              url: "https://example.org",
              description: "",
              icon: "",
              tags: [],
              badge: "",
            },
          ],
        },
      ],
    };
    expect(validateCatalog(valid)).toEqual([]);

    const bad = {
      categories: [
        {
          id: "a",
          title: "A",
          items: [
            {
              id: "x",
              title: "X",
              url: "https://example.com",
              description: "",
              icon: "",
              tags: [],
              badge: 123,
            },
            {
              id: "y",
              title: "Y",
              url: "https://example.org",
              description: "",
              icon: "",
              tags: [],
              badge: true,
            },
          ],
        },
      ],
    };
    const errors = validateCatalog(bad);
    expect(errors).toHaveLength(2);
    expect(errors.every((e) => e.includes("badge"))).toBe(true);
  });
});

describe("validateSetting", () => {
  it("合法设置无错误", () => {
    expect(
      validateSetting({
        title: "网址导航",
        description: "常用链接",
        lang: "zh-Hans",
        defaultTheme: "system",
        defaultView: "icon",
        searchPlaceholder: "搜索链接",
      }),
    ).toEqual([]);
  });

  it("非法 defaultTheme 与 defaultView 产生错误", () => {
    const errors = validateSetting({
      title: "网址导航",
      description: "",
      lang: "zh-Hans",
      defaultTheme: "blue",
      defaultView: "grid",
      searchPlaceholder: "搜索链接",
    });
    expect(errors.length).toBeGreaterThan(0);
  });

  it("接受合法的可选 logo 路径或 http/https 地址及空字符串", () => {
    const base = {
      title: "网址导航",
      description: "常用链接",
      lang: "zh-Hans",
      defaultTheme: "system",
      defaultView: "icon",
      searchPlaceholder: "搜索链接",
    };
    expect(validateSetting({ ...base, logo: "./logo.png" })).toEqual([]);
    expect(
      validateSetting({ ...base, logo: "https://example.com/logo.png" }),
    ).toEqual([]);
    expect(validateSetting({ ...base, logo: "" })).toEqual([]);
  });

  it("非法 logo 值产生错误", () => {
    const base = {
      title: "网址导航",
      description: "常用链接",
      lang: "zh-Hans",
      defaultTheme: "system",
      defaultView: "icon",
      searchPlaceholder: "搜索链接",
    };
    for (const badLogo of [
      "javascript:alert(1)",
      "//evil.example/logo.png",
      123,
    ]) {
      const errors = validateSetting({ ...base, logo: badLogo });
      expect(errors.some((e) => e.includes("logo"))).toBe(true);
    }
  });

  it("接受合法的可选 gtmId 与 gaMeasurementId 及空字符串", () => {
    const base = {
      title: "网址导航",
      description: "常用链接",
      lang: "zh-Hans",
      defaultTheme: "system",
      defaultView: "icon",
      searchPlaceholder: "搜索链接",
    };
    expect(
      validateSetting({
        ...base,
        gtmId: "GTM-M5SRSMT7",
        gaMeasurementId: "G-VL797W46W2",
      }),
    ).toEqual([]);
    expect(
      validateSetting({
        ...base,
        gtmId: "",
        gaMeasurementId: "",
      }),
    ).toEqual([]);
  });

  it("非法 gtmId 或 gaMeasurementId 产生错误", () => {
    const base = {
      title: "网址导航",
      description: "常用链接",
      lang: "zh-Hans",
      defaultTheme: "system",
      defaultView: "icon",
      searchPlaceholder: "搜索链接",
    };
    for (const badGtm of ["G-123", "GTM-", "<script>", 123]) {
      const errors = validateSetting({ ...base, gtmId: badGtm });
      expect(errors.some((e) => e.includes("gtmId"))).toBe(true);
    }
    for (const badGa of ["GTM-123", "G-", "<script>", 123]) {
      const errors = validateSetting({ ...base, gaMeasurementId: badGa });
      expect(errors.some((e) => e.includes("gaMeasurementId"))).toBe(true);
    }
  });
});
