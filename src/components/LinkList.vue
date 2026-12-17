<script setup lang="ts">
import { computed, ref } from "vue";
import {
  measureLaunchOrigin,
  shouldOpenInMobileViewer,
  type LaunchOriginRect,
} from "../mobileViewer";
import {
  firstGlyph,
  swatchFor,
  titleSegments,
} from "../model/display";
import type { ScoredItem } from "../model/types";
import { onCardPointerMove } from "../spotlight";

const props = defineProps<{
  item: ScoredItem;
  openInNewTab: boolean;
  isMobile: boolean;
}>();

const emit = defineEmits<{
  open: [item: ScoredItem, originRect: LaunchOriginRect | null];
}>();

const glyph = computed(() => firstGlyph(props.item.title));
const swatch = computed(() => swatchFor(props.item.id));
const visibleTags = computed(() => props.item.tags.slice(0, 3));
const segs = computed(() => titleSegments(props.item.title, props.item.ranges));

const imgFailed = ref(false);
const showImg = computed(() => !!props.item.icon && !imgFailed.value);

const commitLogUrl = computed(() => props.item.commitLog?.trim() ?? "");
const githubUrl = computed(() => props.item.github?.trim() ?? "");
const badge = computed(() => props.item.badge?.trim() ?? "");

function onMainClick(event: MouseEvent): void {
  if (!shouldOpenInMobileViewer(props.isMobile, event)) return;
  event.preventDefault();
  emit("open", props.item, measureLaunchOrigin(event.currentTarget));
}
</script>

<template>
  <div class="link-list" @pointermove="onCardPointerMove">
    <a
      class="link-list__main"
      :href="item.url"
      :target="openInNewTab ? '_blank' : undefined"
      :rel="openInNewTab ? 'noopener noreferrer' : undefined"
      @click="onMainClick"
    >
      <span class="thumb link-list__thumb" :style="{ background: swatch }">
        <img v-if="showImg" :src="item.icon" alt="" @error="imgFailed = true" />
        <span v-else class="thumb__glyph">{{ glyph }}</span>
      </span>
      <span class="link-list__body">
        <span class="link-list__title-row">
          <span class="link-list__title">
            <template v-for="(seg, i) in segs" :key="i">
              <mark v-if="seg.highlight">{{ seg.text }}</mark>
              <template v-else>{{ seg.text }}</template>
            </template>
          </span>
          <span v-if="badge" class="badge">{{ badge }}</span>
          <svg
            class="link-list__arrow"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <line x1="7" y1="17" x2="17" y2="7" />
            <polyline points="8 7 17 7 17 16" />
          </svg>
        </span>
        <span v-if="item.description" class="link-list__desc">{{
          item.description
        }}</span>
        <span v-if="visibleTags.length > 0" class="link-list__meta">
          <span v-for="tag in visibleTags" :key="tag" class="tag-pill">{{
            tag
          }}</span>
        </span>
      </span>
    </a>
    <div v-if="commitLogUrl || githubUrl" class="link-list__actions">
      <a
        v-if="commitLogUrl"
        class="link-list__action"
        :href="commitLogUrl"
        :target="openInNewTab ? '_blank' : undefined"
        :rel="openInNewTab ? 'noopener noreferrer' : undefined"
        aria-label="Commit Log"
        title="Commit Log"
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
          <circle cx="12" cy="12" r="3.5" />
          <line x1="3" y1="12" x2="8.5" y2="12" />
          <line x1="15.5" y1="12" x2="21" y2="12" />
        </svg>
      </a>
      <a
        v-if="githubUrl"
        class="link-list__action"
        :href="githubUrl"
        :target="openInNewTab ? '_blank' : undefined"
        :rel="openInNewTab ? 'noopener noreferrer' : undefined"
        aria-label="GitHub"
        title="GitHub"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <path
            d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05A9.38 9.38 0 0 1 12 6.96c.85 0 1.71.12 2.51.34 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.26C22 6.58 17.52 2 12 2z"
          />
        </svg>
      </a>
    </div>
  </div>
</template>
