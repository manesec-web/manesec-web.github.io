<script setup lang="ts">
import { computed, ref } from "vue";
import { formatCommitDate } from "../model/changelog";
import { firstGlyph, swatchFor } from "../model/display";
import type { ChangelogEntry } from "../model/types";

const props = defineProps<{
  entry: ChangelogEntry;
  openInNewTab: boolean;
}>();

const glyph = computed(() => firstGlyph(props.entry.title));
const swatch = computed(() => swatchFor(props.entry.itemId));
const formattedDate = computed(() => formatCommitDate(props.entry.date));

const imgFailed = ref(false);
const showImg = computed(() => !!props.entry.icon && !imgFailed.value);
</script>

<template>
  <a
    class="link-list changelog-item"
    :href="entry.commitUrl"
    :target="openInNewTab ? '_blank' : undefined"
    :rel="openInNewTab ? 'noopener noreferrer' : undefined"
  >
    <span class="thumb link-list__thumb" :style="{ background: swatch }">
      <img v-if="showImg" :src="entry.icon" alt="" @error="imgFailed = true" />
      <span v-else class="thumb__glyph">{{ glyph }}</span>
    </span>
    <span class="link-list__body">
      <span class="link-list__title">{{ entry.title }}</span>
      <time
        class="link-list__desc changelog-item__time"
        :datetime="entry.date"
      >
        更新時間：{{ formattedDate }}
      </time>
      <span class="changelog-item__message">{{ entry.message }}</span>
    </span>
  </a>
</template>
