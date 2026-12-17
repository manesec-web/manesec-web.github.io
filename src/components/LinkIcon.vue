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
const segs = computed(() => titleSegments(props.item.title, props.item.ranges));

const imgFailed = ref(false);
const showImg = computed(() => !!props.item.icon && !imgFailed.value);
const badge = computed(() => props.item.badge?.trim() ?? "");

function onClick(event: MouseEvent): void {
  if (!shouldOpenInMobileViewer(props.isMobile, event)) return;
  event.preventDefault();
  emit("open", props.item, measureLaunchOrigin(event.currentTarget));
}
</script>

<template>
  <a
    class="link-icon"
    :href="item.url"
    :target="openInNewTab ? '_blank' : undefined"
    :rel="openInNewTab ? 'noopener noreferrer' : undefined"
    @click="onClick"
    @pointermove="onCardPointerMove"
  >
    <svg
      class="link-icon__arrow"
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
    <span class="thumb link-icon__thumb" :style="{ background: swatch }">
      <img v-if="showImg" :src="item.icon" alt="" @error="imgFailed = true" />
      <span v-else class="thumb__glyph">{{ glyph }}</span>
    </span>
    <span class="link-icon__title">
      <template v-for="(seg, i) in segs" :key="i">
        <mark v-if="seg.highlight">{{ seg.text }}</mark>
        <template v-else>{{ seg.text }}</template>
      </template>
    </span>
    <span v-if="badge" class="badge link-icon__badge">{{ badge }}</span>
  </a>
</template>
