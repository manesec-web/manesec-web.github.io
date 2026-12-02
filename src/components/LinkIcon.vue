<script setup lang="ts">
import { computed, ref } from "vue";
import { firstGlyph, swatchFor, titleSegments } from "../model/display";
import type { ScoredItem } from "../model/types";

const props = defineProps<{
  item: ScoredItem;
  openInNewTab: boolean;
}>();

const glyph = firstGlyph(props.item.title);
const swatch = swatchFor(props.item.id);
const segs = computed(() => titleSegments(props.item.title, props.item.ranges));

const imgFailed = ref(false);
const showImg = computed(() => !!props.item.icon && !imgFailed.value);
</script>

<template>
  <a
    class="link-icon"
    :href="item.url"
    :target="openInNewTab ? '_blank' : undefined"
    :rel="openInNewTab ? 'noopener noreferrer' : undefined"
  >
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
  </a>
</template>
