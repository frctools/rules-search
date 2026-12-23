<template>
  <UButton
    color="neutral"
    variant="outline"
    icon="i-lucide-search"
    aria-label="Jump to rule"
    class="text-muted sm:w-52 sm:justify-start"
    @click="open = true"
  >
    <span class="hidden sm:inline">Jump to rule</span>
    <span class="ml-auto hidden items-center gap-0.5 sm:flex">
      <UKbd value="meta" />
      <UKbd value="K" />
    </span>
  </UButton>

  <UModal v-model:open="open" :ui="{ content: 'sm:max-w-2xl' }">
    <template #content>
      <UCommandPalette
        v-model:search-term="searchTerm"
        :groups="groups"
        :loading="loading"
        :placeholder="`Search ${yearLabel} rules by number or keyword...`"
        close
        :ui="{
          itemLabelPrefix:
            'font-mono font-semibold text-primary w-12 shrink-0 inline-block',
          itemLabelSuffix: 'text-dimmed text-xs',
          itemDescription: 'truncate',
        }"
        class="h-96"
        @update:open="open = $event"
        @update:model-value="open = false"
      >
        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            {{
              searchTerm.trim()
                ? `No rules match “${searchTerm}”.`
                : "Type a rule number like R601, or a keyword."
            }}
          </p>
        </template>
      </UCommandPalette>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { upperFirst } from "scule";
import { watchDebounced } from "@vueuse/core";

const props = defineProps<{ year: string; yearLabel?: string }>();

interface Suggestion {
  id: string;
  name: string;
  type: string;
  summary?: string;
  snippet: string | null;
}

const open = ref(false);
const searchTerm = ref("");
const loading = ref(false);
const suggestions = ref<Suggestion[]>([]);

defineShortcuts({
  meta_k: () => (open.value = !open.value),
});

watch(open, (value) => {
  if (value) {
    searchTerm.value = "";
    suggestions.value = [];
  }
});

let requestId = 0;
watchDebounced(
  searchTerm,
  async (term) => {
    const id = ++requestId;
    const q = term.trim();
    if (!q) {
      suggestions.value = [];
      return;
    }
    loading.value = true;
    try {
      const res = await $fetch<{ hits: Suggestion[] }>("/api/suggest", {
        query: { query: q, year: props.year },
      });
      if (id === requestId) suggestions.value = res.hits;
    } catch {
      if (id === requestId) suggestions.value = [];
    } finally {
      if (id === requestId) loading.value = false;
    }
  },
  { debounce: 60 },
);

const groups = computed(() => [
  {
    id: "rules",
    ignoreFilter: true,
    items: suggestions.value.map((item) => ({
      prefix: item.name,
      label: summaryTitle(item) ?? `${upperFirst(item.type)} ${item.name}`,
      description: item.snippet?.replace(/[\u0001\u0002]/g, "") ?? undefined,
      suffix: item.type == "section" ? "Section" : undefined,
      to: `/${props.year}/rule/${item.name}`,
    })),
  },
]);
</script>
