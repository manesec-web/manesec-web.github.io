<script setup lang="ts">
defineEmits<{
  (e: "clear"): void;
}>();
</script>

<template>
  <div class="empty">
    <span class="empty__badge" aria-hidden="true">
      <svg
        class="empty__icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="11" cy="11" r="7" />
        <line x1="20" y1="20" x2="16.65" y2="16.65" />
        <line x1="8.5" y1="11" x2="13.5" y2="11" />
      </svg>
    </span>
    <p class="empty__text">没有匹配的链接</p>
    <button type="button" class="empty__clear" @click="$emit('clear')">
      清空搜索
    </button>
  </div>
</template>
