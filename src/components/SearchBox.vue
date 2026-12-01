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
  <div class="searchbox">
    <input
      ref="inputEl"
      class="searchbox__input"
      type="search"
      :value="modelValue"
      :placeholder="placeholder"
      @input="onInput"
      @keydown="onKeydown"
    />
  </div>
</template>
