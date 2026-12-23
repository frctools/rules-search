<template>
  <div class="relative">
    <UTextarea
      v-model="text"
      v-bind="$attrs"
      class="w-full"
      :rows="2"
      autoresize
      role="combobox"
      aria-autocomplete="list"
      :aria-expanded="open"
      aria-controls="question-suggestions"
      :aria-activedescendant="
        active >= 0 ? `question-suggestion-${active}` : undefined
      "
      @focus="focused = true"
      @blur="focused = false"
      @keydown="onKeydown"
    />
    <div
      v-if="open"
      class="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-lg border border-default bg-default p-1 shadow-lg"
    >
      <ul id="question-suggestions" role="listbox">
        <li
          v-for="(suggestion, i) in suggestions"
          :id="`question-suggestion-${i}`"
          :key="suggestion"
          role="option"
          :aria-selected="i === active"
          class="flex cursor-pointer items-start gap-2.5 rounded-md px-3 py-2 text-sm"
          :class="i === active ? 'bg-elevated' : ''"
          @mousedown.prevent="pick(suggestion)"
          @mouseenter="active = i"
        >
          <UIcon
            name="i-lucide-sparkles"
            class="mt-0.5 size-4 shrink-0 text-primary"
          />
          <span class="text-muted">
            {{ suggestion.slice(0, typedLength)
            }}<span class="font-medium text-highlighted">{{
              suggestion.slice(typedLength)
            }}</span>
          </span>
        </li>
      </ul>
      <p
        class="flex items-center gap-1 border-t border-default px-3 pt-1.5 pb-1 text-xs text-dimmed"
      >
        <UKbd value="↑" size="sm" /><UKbd value="↓" size="sm" /> to choose,
        <UKbd value="tab" size="sm" /> to edit,
        <UKbd value="enter" size="sm" /> to ask
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { watchDebounced } from "@vueuse/core";

defineOptions({ inheritAttrs: false });

const props = defineProps<{ year: string }>();
const text = defineModel<string>({ required: true });
const emit = defineEmits<{ submit: [] }>();

const suggestions = ref<string[]>([]);
const typedLength = ref(0);
const focused = ref(false);
const dismissed = ref(false);
const active = ref(-1);
const open = computed(
  () => focused.value && !dismissed.value && suggestions.value.length > 0,
);

const MIN_LENGTH = 8;
let requestId = 0;

watchDebounced(
  text,
  async (value) => {
    const id = requestId;
    const typed = value?.trim() ?? "";
    if (typed.length < MIN_LENGTH || typed.endsWith("?")) {
      suggestions.value = [];
      return;
    }
    try {
      const res = await $fetch<{ suggestions: string[] }>(
        "/api/question-suggest",
        {
          method: "POST",
          body: { text: typed, year: props.year },
        },
      );
      if (id !== requestId) return;
      typedLength.value = typed.length;
      suggestions.value = res.suggestions;
      active.value = -1;
    } catch {
      if (id === requestId) suggestions.value = [];
    }
  },
  { debounce: 350 },
);

watch(text, () => {
  requestId++;
  dismissed.value = false;
  const typed = text.value.trim().toLowerCase();
  suggestions.value = suggestions.value.filter(
    (s) => s.toLowerCase().startsWith(typed) && s.length > typed.length + 2,
  );
});

function close() {
  dismissed.value = true;
  active.value = -1;
}

function pick(suggestion: string, submit = true) {
  text.value = suggestion;
  close();
  if (submit) emit("submit");
}

function onKeydown(e: KeyboardEvent) {
  const n = suggestions.value.length;
  if (open.value && e.key == "ArrowDown") {
    e.preventDefault();
    active.value = (active.value + 1) % n;
  } else if (open.value && e.key == "ArrowUp") {
    e.preventDefault();
    active.value = active.value <= 0 ? n - 1 : active.value - 1;
  } else if (open.value && e.key == "Tab" && !e.shiftKey) {
    e.preventDefault();
    pick(suggestions.value[Math.max(active.value, 0)], false);
  } else if (open.value && e.key == "Escape") {
    close();
  } else if (e.key == "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (open.value && active.value >= 0) pick(suggestions.value[active.value]);
    else {
      close();
      emit("submit");
    }
  }
}
</script>
