<script setup lang="ts">
import { computed, ref } from "vue";
import { formatCommitDate } from "../model/changelog";
import { firstGlyph, swatchFor } from "../model/display";
import type { ChangelogEntry } from "../model/types";
import { onCardPointerMove } from "../spotlight";

const props = defineProps<{
  entry: ChangelogEntry;
  openInNewTab: boolean;
}>();

const glyph = computed(() => firstGlyph(props.entry.title));
const swatch = computed(() => swatchFor(props.entry.itemId));
const formattedDate = computed(() => formatCommitDate(props.entry.date));

const imgFailed = ref(false);
const showImg = computed(() => !!props.entry.icon && !imgFailed.value);
const badge = computed(() => props.entry.badge?.trim() ?? "");
</script>

<template>
  <a
    class="link-list changelog-item"
    :href="entry.commitUrl"
    :target="openInNewTab ? '_blank' : undefined"
    :rel="openInNewTab ? 'noopener noreferrer' : undefined"
    @pointermove="onCardPointerMove"
  >
    <span class="thumb link-list__thumb" :style="{ background: swatch }">
      <img v-if="showImg" :src="entry.icon" alt="" @error="imgFailed = true" />
      <span v-else class="thumb__glyph">{{ glyph }}</span>
    </span>
    <span class="link-list__body">
      <span class="link-list__title-row">
        <span class="link-list__title">{{ entry.title }}</span>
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
      <time
        class="link-list__desc changelog-item__time"
        :datetime="entry.date"
      >
        <svg
          class="changelog-item__clock"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15 14" />
        </svg>
        <span>更新時間：{{ formattedDate }}</span>
      </time>
      <span class="changelog-item__message">{{ entry.message }}</span>
    </span>
  </a>
</template>
