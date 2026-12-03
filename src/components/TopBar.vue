<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import type { ViewMode } from "../model/types";

type Theme = "light" | "dark";

const props = defineProps<{
  title: string;
  logo?: string;
  view: ViewMode;
  theme: Theme;
}>();

const logoFailed = ref(false);
watch(
  () => props.logo,
  () => {
    logoFailed.value = false;
  },
);
const logoSrc = computed(() => props.logo?.trim() ?? "");
const showLogo = computed(() => !!logoSrc.value && !logoFailed.value);

const emit = defineEmits<{
  (e: "view-change", mode: ViewMode): void;
  (e: "theme-change"): void;
}>();

const collapsed = ref(false);
const scrolled = ref(false);
const scrollProgress = ref(0);
let lastScrollY = 0;

function updateScrollMetrics(): void {
  const y = window.scrollY;
  scrolled.value = y > 4;
  const maxScroll = Math.max(
    1,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  scrollProgress.value = Math.min(1, Math.max(0, y / maxScroll));
}

function onScroll(): void {
  updateScrollMetrics();
  if (window.innerWidth > 720) {
    collapsed.value = false;
    lastScrollY = window.scrollY;
    return;
  }
  const y = window.scrollY;
  if (y > lastScrollY && y > 8) {
    collapsed.value = true;
  } else if (y < lastScrollY) {
    collapsed.value = false;
  }
  lastScrollY = y;
}

onMounted(() => {
  lastScrollY = window.scrollY;
  updateScrollMetrics();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", updateScrollMetrics, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", updateScrollMetrics);
});
</script>

<template>
  <header
    class="topbar"
    :class="{ 'topbar--collapsed': collapsed, 'topbar--scrolled': scrolled }"
  >
    <div class="topbar__inner">
      <div class="topbar__brand">
        <img
          v-if="showLogo"
          class="topbar__logo"
          :src="logoSrc"
          alt=""
          @error="logoFailed = true"
        />
        <h1 class="topbar__title">{{ title }}</h1>
      </div>
      <div class="topbar__search">
        <slot name="search" />
      </div>
      <div class="topbar__actions">
        <div
          class="view-switch"
          role="group"
          aria-label="视图切换"
          :style="{ '--view-index': view === 'list' ? 0 : 1 }"
        >
          <span class="view-switch__thumb" aria-hidden="true"></span>
          <button
            type="button"
            class="btn view-switch__btn"
            :aria-pressed="view === 'list'"
            aria-label="列表视图"
            @click="emit('view-change', 'list')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
              <rect x="4" y="5" width="16" height="2" rx="1" />
              <rect x="4" y="11" width="16" height="2" rx="1" />
              <rect x="4" y="17" width="16" height="2" rx="1" />
            </svg>
          </button>
          <button
            type="button"
            class="btn view-switch__btn"
            :aria-pressed="view === 'icon'"
            aria-label="图标视图"
            @click="emit('view-change', 'icon')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
              <rect x="4" y="4" width="6" height="6" rx="1" />
              <rect x="14" y="4" width="6" height="6" rx="1" />
              <rect x="4" y="14" width="6" height="6" rx="1" />
              <rect x="14" y="14" width="6" height="6" rx="1" />
            </svg>
          </button>
        </div>
        <button
          type="button"
          class="btn btn--theme"
          :aria-pressed="theme === 'dark'"
          aria-label="切换夜间主题"
          @click="emit('theme-change')"
        >
          <Transition name="icon-swap" mode="out-in">
            <svg
              v-if="theme === 'light'"
              key="light"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="currentColor"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
            <svg v-else key="dark" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4" fill="currentColor" />
              <g stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line x1="12" y1="2" x2="12" y2="4" />
                <line x1="12" y1="20" x2="12" y2="22" />
                <line x1="2" y1="12" x2="4" y2="12" />
                <line x1="20" y1="12" x2="22" y2="12" />
                <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
                <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
                <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
                <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
              </g>
            </svg>
          </Transition>
        </button>
      </div>
    </div>
    <div
      class="topbar__progress"
      aria-hidden="true"
      :style="{ '--scroll-progress': scrollProgress }"
    ></div>
  </header>
</template>
