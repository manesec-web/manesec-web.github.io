import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";
import { buildAnalyticsScript } from "./src/analytics";
import { fetchCatalogCommits } from "./src/githubCommits";
import { buildEmbeddedExitScript } from "./src/mobileViewer";
import { PARENT_THEME_COLORS } from "./src/themeColor";
import type { Catalog, ChangelogEntry, Setting } from "./src/model/types";
import { validateCatalog, validateSetting } from "./src/model/validate";

const rootDir = dirname(fileURLToPath(import.meta.url));

const setting = JSON.parse(
  readFileSync(resolve(rootDir, "data/setting.json"), "utf-8"),
) as unknown;
const catalog = JSON.parse(
  readFileSync(resolve(rootDir, "data/links.json"), "utf-8"),
) as unknown;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function jsonScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function themeScript(): string {
  const defaultTheme =
    typeof setting === "object" && setting !== null
      ? String((setting as Record<string, unknown>).defaultTheme)
      : "system";
  return `(function () {
  try {
    var defaultTheme = ${JSON.stringify(defaultTheme)};
    var themeColors = ${JSON.stringify(PARENT_THEME_COLORS)};
    function setThemeMeta(theme) {
      var color = themeColors[theme];
      if (!color || !document.head) return;
      var existing = document.head.querySelectorAll('meta[name="theme-color"]');
      if (existing.length === 1 && existing[0].getAttribute("content") === color) return;
      var meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      meta.setAttribute("content", color);
      if (existing.length > 0 && existing[0].parentNode) {
        existing[0].parentNode.insertBefore(meta, existing[0]);
      } else {
        document.head.appendChild(meta);
      }
      for (var i = 0; i < existing.length; i += 1) {
        existing[i].remove();
      }
    }
    var fallback = defaultTheme === "light" || defaultTheme === "dark"
      ? defaultTheme
      : (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", fallback);
    setThemeMeta(fallback);
    if (!window.indexedDB) return;
    var req = window.indexedDB.open("nav-preferences", 1);
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains("preferences")) {
        db.createObjectStore("preferences", { keyPath: "key" });
      }
    };
    req.onsuccess = function () {
      var db = req.result;
      try {
        if (!db.objectStoreNames.contains("preferences")) {
          db.close();
          return;
        }
        var tx = db.transaction("preferences", "readonly");
        tx.oncomplete = function () { db.close(); };
        tx.onerror = function () { db.close(); };
        tx.onabort = function () { db.close(); };
        var getReq = tx.objectStore("preferences").get("theme");
        getReq.onsuccess = function () {
          var rec = getReq.result;
          if (
            rec &&
            (rec.value === "light" || rec.value === "dark") &&
            document.documentElement.dataset.themeLocked !== "1" &&
            document.documentElement.dataset.viewerTheme !== "1"
          ) {
            document.documentElement.setAttribute("data-theme", rec.value);
            setThemeMeta(rec.value);
          }
        };
      } catch (e) {
        try { db.close(); } catch (e2) {}
      }
    };
  } catch (e) {}
})();`;
}

function navDataPlugin(): Plugin {
  let changelogPromise: Promise<ChangelogEntry[]> | null = null;

  return {
    name: "nav-data",
    async buildStart() {
      const errors = [...validateSetting(setting), ...validateCatalog(catalog)];
      if (errors.length > 0) {
        throw new Error(
          "数据校验失败:\n" + errors.map((e) => "  - " + e).join("\n"),
        );
      }

      const warn = (msg: string) => {
        if (typeof this.warn === "function") {
          this.warn(msg);
        } else {
          console.warn(msg);
        }
      };

      changelogPromise = fetchCatalogCommits(catalog as Catalog, {
        token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
        onWarn: warn,
      });
      await changelogPromise;
    },
    async transformIndexHtml(html) {
      const changelog = changelogPromise ? await changelogPromise : [];
      const s = setting as unknown as Setting;
      const transformed = html
        .replace("{{LANG}}", escapeHtml(s.lang))
        .replace("{{TITLE}}", escapeHtml(s.title))
        .replace("{{DESCRIPTION}}", escapeHtml(s.description));

      const logoHref = s.logo?.trim() || "./favicon.svg";
      const logoPath = logoHref.split(/[?#]/, 1)[0].toLowerCase();
      const iconType = logoPath.endsWith(".png")
        ? "image/png"
        : logoPath.endsWith(".svg")
          ? "image/svg+xml"
          : logoPath.endsWith(".ico")
            ? "image/x-icon"
            : logoPath.endsWith(".webp")
              ? "image/webp"
              : undefined;

      const iconTags = [
        {
          tag: "link",
          attrs: {
            rel: "icon",
            ...(iconType ? { type: iconType } : {}),
            href: logoHref,
          },
          injectTo: "head" as const,
        },
        ...(logoPath.endsWith(".png")
          ? [
              {
                tag: "link",
                attrs: { rel: "apple-touch-icon", href: logoHref },
                injectTo: "head" as const,
              },
            ]
          : []),
      ];

      const analyticsCode = buildAnalyticsScript({
        gtmId: s.gtmId,
        gaMeasurementId: s.gaMeasurementId,
      });

      return {
        html: transformed,
        tags: [
          ...iconTags,
          ...(analyticsCode
            ? [
                {
                  tag: "script",
                  children: analyticsCode,
                  injectTo: "head" as const,
                },
              ]
            : []),
          {
            tag: "script",
            attrs: { type: "application/json", id: "nav-setting" },
            children: jsonScript(setting),
            injectTo: "head",
          },
          {
            tag: "script",
            attrs: { type: "application/json", id: "nav-links" },
            children: jsonScript(catalog),
            injectTo: "head",
          },
          {
            tag: "script",
            attrs: { type: "application/json", id: "nav-changelog" },
            children: jsonScript(changelog),
            injectTo: "head",
          },
          {
            tag: "script",
            children: themeScript(),
            injectTo: "head-prepend",
          },
          {
            tag: "script",
            children: buildEmbeddedExitScript(),
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}

export default defineConfig({
  base: "./",
  build: {
    outDir: "output",
    emptyOutDir: true,
  },
  plugins: [vue(), navDataPlugin()],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
