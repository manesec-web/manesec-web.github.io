<script setup lang="ts">
import type { LaunchOriginRect } from "../mobileViewer";
import type { ScoredItem, ViewMode } from "../model/types";
import LinkIcon from "./LinkIcon.vue";
import LinkList from "./LinkList.vue";

defineProps<{
  title: string;
  mode: ViewMode;
  items: ScoredItem[];
  openInNewTab: boolean;
  isMobile: boolean;
}>();

const emit = defineEmits<{
  open: [item: ScoredItem, originRect: LaunchOriginRect | null];
}>();
</script>

<template>
  <section class="category">
    <header class="category__header">
      <h2 class="category__title">{{ title }}</h2>
      <span class="category__count" :aria-label="`${items.length} 个项目`">{{
        items.length
      }}</span>
      <span class="category__rule" aria-hidden="true"></span>
    </header>
    <Transition name="view-fade" mode="out-in">
      <div v-if="mode === 'icon'" key="icon" class="category__grid">
        <LinkIcon
          v-for="(item, index) in items"
          :key="item.id"
          :item="item"
          :open-in-new-tab="openInNewTab"
          :is-mobile="isMobile"
          :style="{ '--i': Math.min(index, 12) }"
          @open="(item, rect) => emit('open', item, rect)"
        />
      </div>
      <div v-else key="list" class="category__list">
        <LinkList
          v-for="(item, index) in items"
          :key="item.id"
          :item="item"
          :open-in-new-tab="openInNewTab"
          :is-mobile="isMobile"
          :style="{ '--i': Math.min(index, 12) }"
          @open="(item, rect) => emit('open', item, rect)"
        />
      </div>
    </Transition>
  </section>
</template>
