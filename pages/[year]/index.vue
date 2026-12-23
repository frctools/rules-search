<template>
  <div>
    <Nav v-model="yearNav" page="Search" />
    <UContainer class="py-6 flex flex-col gap-4">
      <UAlert
        v-if="year != useYearsNav()[0].value && !year.includes('ftc')"
        icon="i-lucide-history"
        color="warning"
        variant="subtle"
        :title="`You're viewing the ${year} manual`"
        :actions="[
          {
            label: 'Go to latest',
            to: '/',
            color: 'warning',
            variant: 'outline',
          },
        ]"
        orientation="horizontal"
      />

      <div class="flex flex-col gap-3">
        <UInput
          v-model="query"
          placeholder="Search the manual..."
          icon="i-lucide-search"
          size="xl"
          class="w-full"
          autofocus
          :loading="loading"
        />
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <USelectMenu
            v-model="selectedSections"
            multiple
            :items="sections"
            :loading="sectionsStatus == 'pending'"
            icon="i-lucide-list-filter"
            placeholder="All sections"
            class="w-full sm:w-64"
          >
            <template #default="{ modelValue }">
              <span class="truncate">
                {{
                  !modelValue?.length || modelValue.length === sections?.length
                    ? "All sections"
                    : `${modelValue.length} of ${sections?.length} sections`
                }}
              </span>
            </template>
          </USelectMenu>
          <USwitch v-model="semanticEnabled" label="Semantic search" />
          <div class="flex items-center gap-1 sm:ml-auto">
            <UButton
              :to="`/${year}/manual`"
              color="neutral"
              variant="ghost"
              icon="i-lucide-book-open-text"
            >
              Read the manual
            </UButton>
            <UButton
              :to="`/${year}/advanced`"
              variant="ghost"
              trailing-icon="i-lucide-sparkles"
            >
              Advanced search
            </UButton>
          </div>
        </div>
      </div>

      <div
        v-if="!loading && resultData?.hits?.length"
        class="flex flex-col gap-4"
      >
        <p class="text-sm text-muted">
          {{ resultData.hits.length }} result{{
            resultData.hits.length === 1 ? "" : "s"
          }}
        </p>
        <RuleResultCard
          v-for="result of resultData.hits"
          :key="result.id"
          :rule="result"
          :year="year"
        />
      </div>

      <UEmpty
        v-else-if="loading"
        icon="i-lucide-loader-circle"
        title="Searching..."
        variant="naked"
        :ui="{ avatar: 'animate-spin' }"
        class="py-14"
      />
      <UEmpty
        v-else-if="!query.length"
        icon="i-lucide-book-open"
        title="Search the manual"
        description="Look up rules by number, keyword, or topic."
        variant="naked"
        :actions="[
          {
            label: 'Try a random search',
            icon: 'i-lucide-shuffle',
            variant: 'subtle',
            onClick: randomSearch,
          },
        ]"
        class="py-14"
      />
      <UEmpty
        v-else
        icon="i-lucide-search-x"
        title="No results"
        :description="`Nothing matched “${query}”. Try different keywords or Advanced Search.`"
        variant="naked"
        :actions="[
          {
            label: 'Advanced search',
            icon: 'i-lucide-sparkles',
            variant: 'subtle',
            to: `/${year}/advanced`,
          },
        ]"
        class="py-14"
      />
    </UContainer>
  </div>
</template>

<script setup>
import { watch } from "vue";
import { useRouteQuery } from "@vueuse/router";
import { watchDebounced } from "@vueuse/core";
const route = useRoute();
const validYears = useYears();
if (!validYears.includes(route.params.year)) {
  await navigateTo(`/${validYears[0]}`);
}
const query = useRouteQuery("query", "");
const semanticEnabled = useRouteQuery("semantic", true, {
  get: (v) => v === true || v === "true",
  set: (v) => (v ? "true" : "false"),
});
const year = ref(route.params.year);
const loading = ref(false);

const yearNav = computed({
  get: () =>
    useYearsNav().find((val) => {
      return val.value == year.value;
    }),
  set: (value) => {
    year.value = value.value;
  },
});
const { data: sections, status: sectionsStatus } = await useFetch(
  "/api/facets",
  {
    query: {
      year: year.value,
      facet: "section",
    },
    transform: (hits) =>
      hits.map((section) => {
        return section.value;
      }),
  },
);
const selectedSections = ref([]);
watchEffect(() => (selectedSections.value = sections.value));
const { data, status, error, clear } = await useFetch("/api/search", {
  query: {
    year: year.value,
    query: query.value,
    semantic: semanticEnabled.value,
    sections: selectedSections.value
      .map((section) => `section = '${section}'`)
      .join(" OR "),
  },
  onResponse() {
    loading.value = false;
  },
});
const resultData = ref(data);
resultData.value = data.value;
let requestId = 0;
const refresh = async () => {
  const id = ++requestId;
  loading.value = true;
  try {
    const res = await $fetch("/api/search", {
      query: {
        year: year.value,
        query: query.value,
        semantic: semanticEnabled.value,
        sections: selectedSections.value
          .map((section) => `section = '${section}'`)
          .join(" OR "),
      },
    });
    if (id !== requestId) return;
    resultData.value = res;
    useTrackEvent(semanticEnabled.value ? "semantic_search" : "search");
  } finally {
    if (id === requestId) loading.value = false;
  }
};

const randomSearches = [
  "batteries",
  "wire gauge",
  "scoring",
  "wiring",
  "event rules",
  "alliance selection",
  "extension limits",
  "game piece",
];
const randomSearch = () => {
  query.value =
    randomSearches[Math.floor(Math.random() * randomSearches.length)];
};

watch(query, () => (loading.value = true));
watchDebounced(query, refresh, { debounce: 200 });
watch(semanticEnabled, refresh);
watch(selectedSections, refresh);

useSeoMeta({
  title: `Search the manual`,
});
</script>
<style>
html {
  scrollbar-gutter: stable;
}
</style>
