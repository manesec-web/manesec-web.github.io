<script setup lang="ts">
defineEmits<{
  (e: "clear"): void;
}>();
</script>

<template>
  <div class="empty">
    <p class="empty__text">没有匹配的链接</p>
    <button type="button" class="empty__clear" @click="$emit('clear')">
      清空搜索
    </button>
  </div>
</template>
