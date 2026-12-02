<script setup lang="ts">
import type { ScoredItem, ViewMode } from "../model/types";
import LinkIcon from "./LinkIcon.vue";
import LinkList from "./LinkList.vue";

defineProps<{
  title: string;
  mode: ViewMode;
  items: ScoredItem[];
  openInNewTab: boolean;
}>();
</script>

<template>
  <section class="category">
    <h2 class="category__title">{{ title }}</h2>
    <div v-if="mode === 'icon'" class="category__grid">
      <LinkIcon
        v-for="item in items"
        :key="item.id"
        :item="item"
        :open-in-new-tab="openInNewTab"
      />
    </div>
    <div v-else class="category__list">
      <LinkList
        v-for="item in items"
        :key="item.id"
        :item="item"
        :open-in-new-tab="openInNewTab"
      />
    </div>
  </section>
</template>
