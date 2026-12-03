<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

const props = defineProps<{
  modelValue: string;
  placeholder: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const inputEl = ref<HTMLInputElement | null>(null);

function onInput(event: Event): void {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    if (props.modelValue) {
      emit("update:modelValue", "");
    } else {
      inputEl.value?.blur();
    }
  }
}

function clearInput(): void {
  emit("update:modelValue", "");
  inputEl.value?.focus();
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if (event.key !== "/") return;
  const el = document.activeElement;
  if (!el) {
    event.preventDefault();
    inputEl.value?.focus();
    return;
  }
  const tag = el.tagName.toLowerCase();
  const editable = el instanceof HTMLElement && el.isContentEditable;
  if (tag === "input" || tag === "textarea" || editable) return;
  event.preventDefault();
  inputEl.value?.focus();
}

onMounted(() => window.addEventListener("keydown", onGlobalKeydown));
onUnmounted(() => window.removeEventListener("keydown", onGlobalKeydown));
</script>

<template>
  <div class="searchbox" :class="{ 'searchbox--filled': !!modelValue }">
    <svg
      class="searchbox__icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <line x1="20" y1="20" x2="16.65" y2="16.65" />
    </svg>
    <input
      ref="inputEl"
      class="searchbox__input"
      type="search"
      :value="modelValue"
      :placeholder="placeholder"
      @input="onInput"
      @keydown="onKeydown"
    />
    <button
      v-if="modelValue"
      type="button"
      class="searchbox__clear"
      aria-label="清空搜索"
      @click="clearInput"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <line x1="6" y1="6" x2="18" y2="18" />
        <line x1="18" y1="6" x2="6" y2="18" />
      </svg>
    </button>
    <kbd v-else class="searchbox__kbd" aria-hidden="true">/</kbd>
  </div>
</template>
