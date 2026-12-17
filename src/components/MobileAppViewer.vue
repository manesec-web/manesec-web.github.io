<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import {
  MOBILE_VIEWER_FRAME_NAME,
  computeLaunchTransform,
  isExitMessage,
  isHomeUrl,
  parseThemeColorMessage,
  type LaunchOriginRect,
} from "../mobileViewer";
import { detectDocumentThemeColor } from "../themeColor";
import { firstGlyph, swatchFor } from "../model/display";
import type { LinkItem } from "../model/types";

interface NavigateEventLike extends Event {
  destination?: { url?: string };
}

interface NavigationLike {
  addEventListener: (
    type: "navigate",
    listener: (event: NavigateEventLike) => void,
  ) => void;
  removeEventListener: (
    type: "navigate",
    listener: (event: NavigateEventLike) => void,
  ) => void;
}

const HISTORY_STATE_KEY = "navViewer";
const MIN_SPLASH_MS = 460;
const SLOW_THRESHOLD_MS = 5000;

const props = defineProps<{
  item: LinkItem | null;
  originRect: LaunchOriginRect | null;
}>();

const emit = defineEmits<{
  close: [];
  "theme-color-change": [color: string | null];
}>();

const iframeRef = ref<HTMLIFrameElement | null>(null);
const displayItem = ref<LinkItem | null>(null);
const launchStyle = ref<Record<string, string>>({});
const isReady = ref(false);
const isSlow = ref(false);
const isClosing = ref(false);
const imgFailed = ref(false);

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const transitionDuration = computed(() =>
  prefersReducedMotion() ? 0 : { enter: 440, leave: 380 },
);

const glyph = computed(() =>
  displayItem.value ? firstGlyph(displayItem.value.title) : "",
);
const swatch = computed(() =>
  displayItem.value ? swatchFor(displayItem.value.id) : "var(--card)",
);
const badge = computed(() => displayItem.value?.badge?.trim() ?? "");
const showImg = computed(() => !!displayItem.value?.icon && !imgFailed.value);

let sessionId = 0;
let openedAt = 0;
let closing = false;
let pendingHistoryBack = false;
let historyLengthOnOpen = 0;
let readyTimer: number | null = null;
let slowTimer: number | null = null;
let detachInnerGuards: (() => void) | null = null;
let detachOuterListeners: (() => void) | null = null;
let detectedThemeColor: string | null = null;
let explicitThemeColor: string | null = null;
let lastEmittedThemeColor: string | null = null;

function emitThemeColor(next: string | null): void {
  if (next === lastEmittedThemeColor) return;
  lastEmittedThemeColor = next;
  emit("theme-color-change", next);
}

function syncActiveThemeColor(): void {
  const active =
    props.item && isReady.value && !closing
      ? (explicitThemeColor ?? detectedThemeColor)
      : null;
  emitThemeColor(active);
}

function clearTimers(): void {
  if (readyTimer !== null) {
    window.clearTimeout(readyTimer);
    readyTimer = null;
  }
  if (slowTimer !== null) {
    window.clearTimeout(slowTimer);
    slowTimer = null;
  }
}

function cleanupInnerGuards(): void {
  detachInnerGuards?.();
  detachInnerGuards = null;
}

function cleanupOuterListeners(): void {
  detachOuterListeners?.();
  detachOuterListeners = null;
}

function setBodyLocked(locked: boolean): void {
  if (locked) {
    document.documentElement.classList.add("viewer-open");
  } else {
    document.documentElement.classList.remove("viewer-open");
  }
}

function isViewerHistoryState(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as Record<string, unknown>)[HISTORY_STATE_KEY] === true
  );
}

function finishClose(fromPopstate: boolean): void {
  if (closing) return;
  closing = true;
  isClosing.value = true;
  sessionId += 1;
  detectedThemeColor = null;
  explicitThemeColor = null;
  emitThemeColor(null);
  clearTimers();
  cleanupInnerGuards();
  cleanupOuterListeners();
  setBodyLocked(false);

  if (!fromPopstate && isViewerHistoryState(window.history.state)) {
    if (window.history.length === historyLengthOnOpen) {
      pendingHistoryBack = true;
    } else {
      window.history.replaceState(null, "");
    }
  }

  emit("close");
}

function onAfterLeave(): void {
  if (props.item) return;
  isClosing.value = false;
  displayItem.value = null;
  if (pendingHistoryBack) {
    pendingHistoryBack = false;
    if (isViewerHistoryState(window.history.state)) {
      window.history.back();
    }
  }
}

function requestClose(): void {
  finishClose(false);
}

function attachInnerGuards(frame: HTMLIFrameElement): void {
  cleanupInnerGuards();

  let win: (Window & { navigation?: NavigationLike }) | null = null;
  let doc: Document | null = null;
  try {
    win = frame.contentWindow as
      | (Window & { navigation?: NavigationLike })
      | null;
    doc = frame.contentDocument;
  } catch {
    return;
  }
  if (!win || !doc) return;

  const hostUrl = window.location.href;
  const cleanups: (() => void)[] = [];

  const sampleTheme = (preferMeta = false): void => {
    try {
      if (!win || !doc || closing) return;
      const detected = detectDocumentThemeColor(win, doc, { preferMeta });
      if (detected) {
        detectedThemeColor = detected;
        syncActiveThemeColor();
      }
    } catch {
      // Ignore cross-origin frame access errors.
    }
  };

  let rafId: number | null = null;
  let pendingPreferMeta = false;
  const scheduleThemeSync = (preferMeta = false): void => {
    if (preferMeta) pendingPreferMeta = true;
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      const useMeta = pendingPreferMeta;
      pendingPreferMeta = false;
      sampleTheme(useMeta);
    });
  };
  cleanups.push(() => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  const routeTimers = new Set<number>();
  const scheduleRouteThemeSync = (): void => {
    const id = window.setTimeout(() => {
      routeTimers.delete(id);
      sampleTheme(false);
    }, 80);
    routeTimers.add(id);
  };
  cleanups.push(() => {
    for (const id of routeTimers) {
      window.clearTimeout(id);
    }
    routeTimers.clear();
  });

  sampleTheme(false);
  const earlyTimer = window.setTimeout(() => sampleTheme(false), 160);
  const lateTimer = window.setTimeout(() => sampleTheme(false), 500);
  cleanups.push(() => {
    window.clearTimeout(earlyTimer);
    window.clearTimeout(lateTimer);
  });

  if (typeof MutationObserver !== "undefined") {
    try {
      if (doc.head) {
        const headObserver = new MutationObserver((mutations) => {
          const hasThemeMetaMutation = mutations.some((m) => {
            const target = m.target as Element | null;
            if (target?.tagName?.toUpperCase() === "META") {
              return (
                target.getAttribute("name")?.trim().toLowerCase() ===
                "theme-color"
              );
            }
            for (const node of Array.from(m.addedNodes)) {
              if ((node as Element).tagName?.toUpperCase() === "META") {
                return true;
              }
            }
            for (const node of Array.from(m.removedNodes)) {
              if ((node as Element).tagName?.toUpperCase() === "META") {
                return true;
              }
            }
            return false;
          });
          if (hasThemeMetaMutation) {
            scheduleThemeSync(true);
          }
        });
        headObserver.observe(doc.head, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["content", "media", "name"],
        });
        cleanups.push(() => {
          try {
            headObserver.disconnect();
          } catch {
            // Ignore cleanup errors.
          }
        });
      }
    } catch {
      // Ignore cross-origin observer errors.
    }

    try {
      if (doc.documentElement) {
        const rootObserver = new MutationObserver(() => {
          scheduleThemeSync(false);
        });
        rootObserver.observe(doc.documentElement, {
          attributes: true,
          attributeFilter: [
            "class",
            "style",
            "data-theme",
            "theme",
            "data-color-scheme",
            "data-bs-theme",
          ],
        });
        cleanups.push(() => {
          try {
            rootObserver.disconnect();
          } catch {
            // Ignore cleanup errors.
          }
        });
      }
    } catch {
      // Ignore cross-origin observer errors.
    }

    try {
      if (doc.body) {
        const bodyObserver = new MutationObserver(() => {
          scheduleThemeSync(false);
        });
        bodyObserver.observe(doc.body, {
          attributes: true,
          attributeFilter: ["class", "style", "data-theme", "theme"],
        });
        cleanups.push(() => {
          try {
            bodyObserver.disconnect();
          } catch {
            // Ignore cleanup errors.
          }
        });
      }
    } catch {
      // Ignore cross-origin observer errors.
    }
  }

  try {
    const innerMql = win.matchMedia?.("(prefers-color-scheme: dark)");
    if (innerMql && typeof innerMql.addEventListener === "function") {
      const onSchemeChange = (): void => {
        scheduleThemeSync(false);
      };
      innerMql.addEventListener("change", onSchemeChange);
      cleanups.push(() => {
        try {
          innerMql.removeEventListener("change", onSchemeChange);
        } catch {
          // Ignore cross-origin cleanup errors.
        }
      });
    }
  } catch {
    // Ignore matchMedia errors.
  }

  const onDocClick = (event: MouseEvent): void => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const rawTarget = event.target as {
      closest?: (selector: string) => Element | null;
      parentElement?: Element | null;
    } | null;
    const anchor = (
      typeof rawTarget?.closest === "function"
        ? rawTarget.closest("a[href]")
        : rawTarget?.parentElement?.closest?.("a[href]")
    ) as HTMLAnchorElement | null;
    if (!anchor || anchor.hasAttribute("download")) return;

    const rawHref = anchor.getAttribute("href");
    if (!rawHref) return;

    let resolvedHref = "";
    try {
      resolvedHref = anchor.href || new URL(rawHref, win.location.href).href;
    } catch {
      return;
    }

    if (isHomeUrl(resolvedHref, hostUrl)) {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
    }
  };

  try {
    doc.addEventListener("click", onDocClick, true);
    cleanups.push(() => {
      try {
        doc?.removeEventListener("click", onDocClick, true);
      } catch {
        // Ignore cross-origin cleanup errors.
      }
    });
  } catch {
    // Ignore cross-origin access errors.
  }

  try {
    const nav = win.navigation;
    if (nav && typeof nav.addEventListener === "function") {
      const onNavigate = (event: NavigateEventLike): void => {
        const destUrl = event.destination?.url;
        if (destUrl && isHomeUrl(destUrl, hostUrl)) {
          if (event.cancelable) {
            event.preventDefault();
          }
          requestClose();
        }
      };
      nav.addEventListener("navigate", onNavigate);
      cleanups.push(() => {
        try {
          nav.removeEventListener("navigate", onNavigate);
        } catch {
          // Ignore cross-origin cleanup errors.
        }
      });
    }
  } catch {
    // Ignore missing/restricted navigation API.
  }

  try {
    const onInnerPopstate = (): void => {
      try {
        if (isHomeUrl(win!.location.href, hostUrl)) {
          requestClose();
          return;
        }
        scheduleRouteThemeSync();
      } catch {
        // Cross-origin frame navigated away from host origin.
      }
    };
    win.addEventListener("popstate", onInnerPopstate);
    cleanups.push(() => {
      try {
        win?.removeEventListener("popstate", onInnerPopstate);
      } catch {
        // Ignore cross-origin cleanup errors.
      }
    });
  } catch {
    // Ignore cross-origin access errors.
  }

  try {
    const historyObj = win.history as History & {
      __navWrapped?: boolean;
    };
    if (historyObj && !historyObj.__navWrapped) {
      const origPush = historyObj.pushState.bind(historyObj);
      const origReplace = historyObj.replaceState.bind(historyObj);

      const checkHistoryTarget = (url?: string | URL | null): boolean => {
        if (url === undefined || url === null) return false;
        try {
          const resolved = new URL(String(url), win!.location.href).href;
          if (isHomeUrl(resolved, hostUrl)) {
            requestClose();
            return true;
          }
        } catch {
          return false;
        }
        return false;
      };

      historyObj.pushState = (
        data: unknown,
        unused: string,
        url?: string | URL | null,
      ): void => {
        if (checkHistoryTarget(url)) return;
        origPush(data, unused, url);
        scheduleRouteThemeSync();
      };

      historyObj.replaceState = (
        data: unknown,
        unused: string,
        url?: string | URL | null,
      ): void => {
        if (checkHistoryTarget(url)) return;
        origReplace(data, unused, url);
        scheduleRouteThemeSync();
      };

      historyObj.__navWrapped = true;
      cleanups.push(() => {
        try {
          historyObj.pushState = origPush;
          historyObj.replaceState = origReplace;
          delete historyObj.__navWrapped;
        } catch {
          // Ignore cross-origin cleanup errors.
        }
      });
    }
  } catch {
    // Ignore restricted history mutation.
  }

  detachInnerGuards = () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}

function onIframeLoad(): void {
  const frame = iframeRef.value;
  if (!frame || !props.item || closing) return;

  const currentSession = sessionId;

  try {
    const href = frame.contentWindow?.location?.href ?? "";
    if (href === "about:blank") {
      return;
    }
    if (href && isHomeUrl(href, window.location.href)) {
      requestClose();
      return;
    }
  } catch {
    // Cross-origin page loaded; cannot be host home path.
  }

  attachInnerGuards(frame);

  if (slowTimer !== null) {
    window.clearTimeout(slowTimer);
    slowTimer = null;
  }

  const revealFrame = (): void => {
    try {
      const innerWin = frame.contentWindow;
      const innerDoc = frame.contentDocument;
      if (innerWin && innerDoc) {
        const detected = detectDocumentThemeColor(innerWin, innerDoc);
        if (detected) {
          detectedThemeColor = detected;
        }
      }
    } catch {
      // Ignore cross-origin frame access errors.
    }
    isReady.value = true;
    syncActiveThemeColor();
  };

  const reducedMotion = prefersReducedMotion();
  const elapsed = Date.now() - openedAt;
  const remaining = reducedMotion ? 0 : Math.max(0, MIN_SPLASH_MS - elapsed);

  if (remaining === 0) {
    revealFrame();
    return;
  }

  readyTimer = window.setTimeout(() => {
    readyTimer = null;
    if (currentSession === sessionId && !closing) {
      revealFrame();
    }
  }, remaining);
}

function setupSession(nextItem: LinkItem): void {
  sessionId += 1;
  const currentSession = sessionId;

  clearTimers();
  cleanupInnerGuards();
  cleanupOuterListeners();

  closing = false;
  isClosing.value = false;
  pendingHistoryBack = false;
  detectedThemeColor = null;
  explicitThemeColor = null;
  emitThemeColor(null);
  displayItem.value = nextItem;
  isReady.value = false;
  isSlow.value = false;
  imgFailed.value = false;
  openedAt = Date.now();

  const transform = computeLaunchTransform(props.originRect, {
    width: window.innerWidth,
    height: window.innerHeight,
  });
  launchStyle.value = {
    "--launch-dx": `${transform.dx.toFixed(1)}px`,
    "--launch-dy": `${transform.dy.toFixed(1)}px`,
    "--launch-scale": `${transform.scale.toFixed(3)}`,
  };

  setBodyLocked(true);

  if (!isViewerHistoryState(window.history.state)) {
    window.history.pushState({ [HISTORY_STATE_KEY]: true }, "");
  }
  historyLengthOnOpen = window.history.length;

  const onMessage = (event: MessageEvent): void => {
    if (event.source !== iframeRef.value?.contentWindow) return;
    if (
      event.origin === window.location.origin &&
      isExitMessage(event.data)
    ) {
      requestClose();
      return;
    }
    const msgColor = parseThemeColorMessage(event.data);
    if (msgColor) {
      explicitThemeColor = msgColor;
      syncActiveThemeColor();
    }
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
    }
  };

  const onPopstate = (event: PopStateEvent): void => {
    if (props.item && !isViewerHistoryState(event.state)) {
      finishClose(true);
    }
  };

  window.addEventListener("message", onMessage);
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("popstate", onPopstate);

  detachOuterListeners = () => {
    window.removeEventListener("message", onMessage);
    window.removeEventListener("keydown", onKeydown);
    window.removeEventListener("popstate", onPopstate);
  };

  slowTimer = window.setTimeout(() => {
    slowTimer = null;
    if (currentSession === sessionId && !isReady.value && !closing) {
      isSlow.value = true;
    }
  }, SLOW_THRESHOLD_MS);
}

watch(
  () => props.item,
  (nextItem) => {
    if (nextItem) {
      setupSession(nextItem);
    } else {
      sessionId += 1;
      isClosing.value = true;
      detectedThemeColor = null;
      explicitThemeColor = null;
      emitThemeColor(null);
      clearTimers();
      cleanupInnerGuards();
      cleanupOuterListeners();
      setBodyLocked(false);
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  sessionId += 1;
  detectedThemeColor = null;
  explicitThemeColor = null;
  emitThemeColor(null);
  clearTimers();
  cleanupInnerGuards();
  cleanupOuterListeners();
  setBodyLocked(false);
});
</script>

<template>
  <Transition
    name="viewer-launch"
    :duration="transitionDuration"
    @after-leave="onAfterLeave"
  >
    <div
      v-if="item && displayItem"
      class="mobile-viewer"
      role="dialog"
      aria-modal="true"
      :aria-label="displayItem.title"
    >
      <div class="mobile-viewer__backdrop" aria-hidden="true"></div>
      <div class="mobile-viewer__shell" :style="launchStyle">
        <iframe
          ref="iframeRef"
          class="mobile-viewer__frame"
          :class="{ 'mobile-viewer__frame--ready': isReady }"
          :name="MOBILE_VIEWER_FRAME_NAME"
          :src="displayItem.url"
          :title="displayItem.title"
          @load="onIframeLoad"
        />
        <Transition name="viewer-splash">
          <div
            v-if="!isReady"
            class="mobile-viewer__splash"
            aria-live="polite"
          >
            <div class="mobile-viewer__aura" aria-hidden="true"></div>
            <div class="mobile-viewer__splash-body">
              <div class="mobile-viewer__icon-stage">
                <span class="mobile-viewer__ring" aria-hidden="true"></span>
                <span
                  class="mobile-viewer__ring mobile-viewer__ring--delay"
                  aria-hidden="true"
                ></span>
                <span
                  class="thumb mobile-viewer__icon"
                  :style="{ background: swatch }"
                >
                  <img
                    v-if="showImg"
                    :src="displayItem.icon"
                    alt=""
                    @error="imgFailed = true"
                  />
                  <span v-else class="thumb__glyph">{{ glyph }}</span>
                </span>
              </div>
              <div class="mobile-viewer__heading">
                <p class="mobile-viewer__title">{{ displayItem.title }}</p>
                <span v-if="badge" class="badge">{{ badge }}</span>
              </div>
              <p class="mobile-viewer__status">
                {{
                  isSlow
                    ? "載入時間較長，可繼續等待或改在瀏覽器開啟"
                    : "正在啟動…"
                }}
              </p>
              <div class="mobile-viewer__progress" aria-hidden="true">
                <span class="mobile-viewer__progress-bar"></span>
              </div>
            </div>
            <div class="mobile-viewer__splash-actions">
              <a
                v-if="isSlow"
                class="mobile-viewer__action mobile-viewer__action--primary"
                :href="displayItem.url"
                target="_blank"
                rel="noopener noreferrer"
              >
                在瀏覽器開啟
              </a>
              <button
                type="button"
                class="mobile-viewer__action"
                @click="requestClose()"
              >
                取消
              </button>
            </div>
          </div>
        </Transition>
        <div
          v-if="isClosing && isReady"
          class="mobile-viewer__exit-veil"
          aria-hidden="true"
        >
          <span
            class="thumb mobile-viewer__exit-icon"
            :style="{ background: swatch }"
          >
            <img
              v-if="showImg"
              :src="displayItem.icon"
              alt=""
              @error="imgFailed = true"
            />
            <span v-else class="thumb__glyph">{{ glyph }}</span>
          </span>
        </div>
      </div>
    </div>
  </Transition>
</template>
