<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import CategoryBlock from "./components/CategoryBlock.vue";
import ChangelogBlock from "./components/ChangelogBlock.vue";
import EmptyState from "./components/EmptyState.vue";
import SearchBox from "./components/SearchBox.vue";
import TopBar from "./components/TopBar.vue";
import { searchCatalog } from "./model/catalog";
import { parseChangelog } from "./model/changelog";
import {
  detectMobile,
  installMobileZoomGuard,
  watchMobile,
} from "./device";
import type { Catalog, Setting, ViewMode } from "./model/types";
import { validateCatalog, validateSetting } from "./model/validate";
import {
  parseTheme,
  readPreferences,
  writePreference,
  type ResolvedTheme,
} from "./preferences";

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

let userSetTheme = false;
let userSetView = false;
let disposed = false;

function applyTheme(value: ResolvedTheme): void {
  theme.value = value;
  document.documentElement.setAttribute("data-theme", value);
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

const groups = computed(() => searchCatalog(catalog, query.value));
const hasQuery = computed(() => query.value.trim() !== "");
const totalCount = computed(
  () => groups.value.reduce((n, group) => n + group.items.length, 0),
);

onMounted(() => {
  applyTheme(theme.value);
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
    >
      <template #search>
        <SearchBox
          :model-value="query"
          :placeholder="setting.searchPlaceholder"
          @update:model-value="query = $event"
        />
      </template>
    </TopBar>
    <main class="content">
      <p v-if="hasQuery" class="result-count">{{ totalCount }} 个链接</p>
      <EmptyState v-if="hasQuery && groups.length === 0" @clear="clearSearch" />
      <template v-else>
        <CategoryBlock
          v-for="group in groups"
          :key="group.id"
          :title="group.title"
          :mode="view"
          :items="group.items"
          :open-in-new-tab="openInNewTab"
        />
        <ChangelogBlock
          v-if="!hasQuery"
          :entries="changelog"
          :open-in-new-tab="openInNewTab"
        />
      </template>
    </main>
    <footer class="site-footer">
      <div class="site-footer__inner">
        <p class="site-footer__text">Build with ❤ by Mane</p>
      </div>
    </footer>
  </template>
</template>
