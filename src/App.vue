<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import CategoryBlock from "./components/CategoryBlock.vue";
import ChangelogBlock from "./components/ChangelogBlock.vue";
import EmptyState from "./components/EmptyState.vue";
import MobileAppViewer from "./components/MobileAppViewer.vue";
import SearchBox from "./components/SearchBox.vue";
import TopBar from "./components/TopBar.vue";
import { searchCatalog } from "./model/catalog";
import { parseChangelog } from "./model/changelog";
import {
  detectMobile,
  installMobileZoomGuard,
  watchMobile,
} from "./device";
import type { LaunchOriginRect } from "./mobileViewer";
import type { Catalog, LinkItem, Setting, ViewMode } from "./model/types";
import { validateCatalog, validateSetting } from "./model/validate";
import {
  parseTheme,
  readPreferences,
  writePreference,
  type ResolvedTheme,
} from "./preferences";
import {
  applyDocumentThemeColor,
  readParentThemeColor,
  resolveColorSchemeFromHex,
} from "./themeColor";

function readInjected(id: string): unknown {
  const el = document.getElementById(id);
  if (!el) return undefined;
  try {
    return JSON.parse(el.textContent ?? "null");
  } catch {
    return undefined;
  }
}

const settingRaw = readInjected("nav-setting");
const catalogRaw = readInjected("nav-links");

const settingErrors = validateSetting(settingRaw);
const catalogErrors = validateCatalog(catalogRaw);
const invalid = settingErrors.length > 0 || catalogErrors.length > 0;
const firstError = [...settingErrors, ...catalogErrors][0] ?? "";

const setting = (settingRaw ?? {}) as Setting;
const catalog = (catalogRaw ?? { categories: [] }) as Catalog;
const changelog = parseChangelog(readInjected("nav-changelog"));

const query = ref("");

function prefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveDefaultTheme(): ResolvedTheme {
  if (setting.defaultTheme === "light" || setting.defaultTheme === "dark") {
    return setting.defaultTheme;
  }
  return prefersDark() ? "dark" : "light";
}

const initialTheme: ResolvedTheme =
  parseTheme(document.documentElement.getAttribute("data-theme")) ??
  resolveDefaultTheme();

const theme = ref<ResolvedTheme>(initialTheme);
const view = ref<ViewMode>(setting.defaultView ?? "list");
const isMobile = ref(detectMobile());
const openInNewTab = computed(() => !isMobile.value);
const showBackTop = ref(false);
const activeApp = ref<LinkItem | null>(null);
const launchOrigin = ref<LaunchOriginRect | null>(null);
const viewerThemeColor = ref<string | null>(null);

function syncChromeThemeColor(): void {
  const root = document.documentElement;
  if (viewerThemeColor.value) {
    root.style.setProperty("--viewer-theme-color", viewerThemeColor.value);
    root.dataset.viewerTheme = "1";
    applyDocumentThemeColor(viewerThemeColor.value, {
      colorScheme: resolveColorSchemeFromHex(viewerThemeColor.value),
    });
  } else {
    root.style.removeProperty("--viewer-theme-color");
    delete root.dataset.viewerTheme;
    applyDocumentThemeColor(readParentThemeColor(theme.value), {
      colorScheme: null,
    });
  }
}

watch(viewerThemeColor, () => {
  syncChromeThemeColor();
});

function openMobileApp(
  item: LinkItem,
  originRect: LaunchOriginRect | null,
): void {
  viewerThemeColor.value = null;
  launchOrigin.value = originRect;
  activeApp.value = item;
}

function closeMobileApp(): void {
  viewerThemeColor.value = null;
  activeApp.value = null;
}

let userSetTheme = false;
let userSetView = false;
let disposed = false;
let themeAnimTimer: number | null = null;

function applyTheme(value: ResolvedTheme): void {
  theme.value = value;
  document.documentElement.setAttribute("data-theme", value);
  syncChromeThemeColor();
}

let mql: MediaQueryList | null = null;
let stopMobileListener: (() => void) | null = null;
let stopZoomGuard: (() => void) | null = null;

function syncSystemTheme(event: MediaQueryListEvent): void {
  applyTheme(event.matches ? "dark" : "light");
}

function stopSystemListener(): void {
  if (mql) {
    mql.removeEventListener("change", syncSystemTheme);
    mql = null;
  }
}

function startSystemListener(): void {
  stopSystemListener();
  if (setting.defaultTheme !== "system") return;
  mql = window.matchMedia("(prefers-color-scheme: dark)");
  mql.addEventListener("change", syncSystemTheme);
}

function toggleTheme(): void {
  userSetTheme = true;
  document.documentElement.dataset.themeLocked = "1";
  document.documentElement.classList.add("theme-animating");
  if (themeAnimTimer !== null) {
    window.clearTimeout(themeAnimTimer);
  }
  themeAnimTimer = window.setTimeout(() => {
    document.documentElement.classList.remove("theme-animating");
  document.documentElement.style.removeProperty("--viewer-theme-color");
  delete document.documentElement.dataset.viewerTheme;
    themeAnimTimer = null;
  }, 350);
  const next: ResolvedTheme = theme.value === "dark" ? "light" : "dark";
  applyTheme(next);
  stopSystemListener();
  void writePreference("theme", next);
}

function setView(mode: ViewMode): void {
  userSetView = true;
  view.value = mode;
  void writePreference("view", mode);
}

function clearSearch(): void {
  query.value = "";
}

function updateBackTop(): void {
  showBackTop.value = window.scrollY > 320;
}

function scrollToTop(): void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

const groups = computed(() => searchCatalog(catalog, query.value));
const hasQuery = computed(() => query.value.trim() !== "");
const totalCount = computed(
  () => groups.value.reduce((n, group) => n + group.items.length, 0),
);

onMounted(() => {
  applyTheme(theme.value);
  updateBackTop();
  window.addEventListener("scroll", updateBackTop, { passive: true });
  stopMobileListener = watchMobile((next) => {
    isMobile.value = next;
  });
  stopZoomGuard = installMobileZoomGuard();
  void readPreferences().then((prefs) => {
    if (disposed) return;
    if (!userSetView && prefs.view) {
      view.value = prefs.view;
    }
    if (!userSetTheme) {
      if (prefs.theme) {
        applyTheme(prefs.theme);
        stopSystemListener();
      } else {
        applyTheme(resolveDefaultTheme());
        startSystemListener();
      }
    }
  });
});

onUnmounted(() => {
  disposed = true;
  if (themeAnimTimer !== null) {
    window.clearTimeout(themeAnimTimer);
    themeAnimTimer = null;
  }
  document.documentElement.classList.remove("theme-animating");
  document.documentElement.style.removeProperty("--viewer-theme-color");
  delete document.documentElement.dataset.viewerTheme;
  window.removeEventListener("scroll", updateBackTop);
  stopSystemListener();
  stopMobileListener?.();
  stopMobileListener = null;
  stopZoomGuard?.();
  stopZoomGuard = null;
});
</script>

<template>
  <div v-if="invalid" class="error">
    <h1 class="error__title">数据无效</h1>
    <p class="error__msg">{{ firstError }}</p>
  </div>
  <template v-else>
    <TopBar
      :title="setting.title"
      :logo="setting.logo"
      :view="view"
      :theme="theme"
      @view-change="setView"
      @theme-change="toggleTheme"
    />
    <main class="content">
      <div class="content__search">
        <SearchBox
          :model-value="query"
          :placeholder="setting.searchPlaceholder"
          @update:model-value="query = $event"
        />
      </div>
      <div v-if="hasQuery" class="result-bar">
        <p class="result-count">{{ totalCount }} 个链接</p>
        <button
          type="button"
          class="result-bar__clear"
          @click="clearSearch"
        >
          清空
        </button>
      </div>
      <EmptyState v-if="hasQuery && groups.length === 0" @clear="clearSearch" />
      <template v-else>
        <CategoryBlock
          v-for="group in groups"
          :key="group.id"
          :title="group.title"
          :mode="view"
          :items="group.items"
          :open-in-new-tab="openInNewTab"
          :is-mobile="isMobile"
          @open="openMobileApp"
        />
        <ChangelogBlock
          v-if="!hasQuery"
          :entries="changelog"
          :open-in-new-tab="openInNewTab"
        />
      </template>
    </main>
    <Transition name="fab-fade">
      <button
        v-if="showBackTop"
        type="button"
        class="back-top"
        aria-label="回到顶部"
        @click="scrollToTop"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <line x1="12" y1="19" x2="12" y2="5" />
          <polyline points="5 12 12 5 19 12" />
        </svg>
      </button>
    </Transition>
    <footer class="site-footer">
      <div class="site-footer__inner">
        <p class="site-footer__text">
          Build with
          <span class="site-footer__heart" aria-hidden="true">❤</span> by Mane
        </p>
      </div>
    </footer>
    <MobileAppViewer
      :item="activeApp"
      :origin-rect="launchOrigin"
      @close="closeMobileApp"
      @theme-color-change="viewerThemeColor = $event"
    />
  </template>
</template>
