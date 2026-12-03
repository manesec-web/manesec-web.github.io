<script setup lang="ts">
import type { ChangelogEntry } from "../model/types";
import ChangelogItem from "./ChangelogItem.vue";

defineProps<{
  entries: ChangelogEntry[];
  openInNewTab: boolean;
}>();
</script>

<template>
  <section class="category changelog">
    <header class="category__header">
      <h2 class="category__title">更新日志</h2>
      <span v-if="entries.length > 0" class="category__count"
        >最近 {{ entries.length }} 项</span
      >
      <span class="category__rule" aria-hidden="true"></span>
    </header>
    <ol v-if="entries.length > 0" class="changelog__timeline">
      <li
        v-for="(entry, index) in entries"
        :key="entry.id"
        class="changelog__entry"
        :class="{ 'changelog__entry--latest': index === 0 }"
        :style="{ '--i': Math.min(index, 12) }"
      >
        <ChangelogItem :entry="entry" :open-in-new-tab="openInNewTab" />
      </li>
    </ol>
    <p v-else class="changelog__empty">暂无更新记录</p>
  </section>
</template>
