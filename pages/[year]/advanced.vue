<template>
  <div>
    <Nav v-model="yearNav" page="Advanced Search" />
    <UContainer class="py-6 flex flex-col gap-8">
      <PageHeading
        title="Ask the manual"
        description="Describe a situation in plain English and get the rules that apply."
      >
      </PageHeading>

      <form class="flex flex-col gap-3" @submit.prevent="runAdvancedSearch">
        <QuestionInput
          v-model="query"
          :year="year"
          size="xl"
          autofocus
          :placeholder="
            randomExample ? `e.g. ${randomExample}` : 'Ask a question...'
          "
          @submit="runAdvancedSearch"
        />
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <USelectMenu
            v-model="selectedSections"
            multiple
            :items="sections"
            :loading="sectionsStatus === 'pending'"
            icon="i-lucide-list-filter"
            size="sm"
            class="w-full sm:w-56"
            placeholder="All sections"
          />
          <UButton
            :to="`/${year}`"
            variant="link"
            size="sm"
            color="neutral"
            class="px-0"
          >
            Keyword search
          </UButton>
          <UButton
            type="submit"
            trailing-icon="i-lucide-arrow-right"
            class="sm:ml-auto"
            :loading="loading"
            :disabled="!query.trim().length"
          >
            Ask
          </UButton>
        </div>
      </form>

      <UAlert
        v-if="errorMessage"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Advanced search failed"
        :description="errorMessage"
      />

      <section v-if="loading" class="flex flex-col gap-4" aria-busy="true">
        <p class="text-sm text-muted">
          Reading the manual. This can take a few seconds.
        </p>
        <div
          v-for="i in 3"
          :key="i"
          class="rounded-lg border border-default p-5 flex flex-col gap-3"
        >
          <USkeleton class="h-3 w-40" />
          <USkeleton class="h-5 w-2/3" />
          <USkeleton class="h-3.5 w-full" />
          <USkeleton class="h-3.5 w-5/6" />
        </div>
      </section>

      <section v-else-if="result?.hits?.length" class="flex flex-col gap-4">
        <p class="text-sm text-muted">
          {{ result.hits.length }} relevant rule{{
            result.hits.length === 1 ? "" : "s"
          }}. Read each rule in full before relying on it.
        </p>
        <RuleResultCard
          v-for="item in result.hits"
          :key="item.id"
          :rule="item"
          :year="year"
          :highlights="item.highlights"
        />
      </section>

      <UEmpty
        v-else-if="result"
        icon="i-lucide-search-x"
        title="No matching rules"
        description="Try rephrasing your question or widening the sections."
        variant="naked"
        class="py-12"
      />

      <section v-else-if="!errorMessage" class="flex flex-col gap-3">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-muted">
          Works best when you
        </h2>
        <ul class="flex flex-col gap-2 text-sm text-toned">
          <li class="flex gap-2.5">
            <UIcon
              name="i-lucide-message-circle-question"
              class="size-4 mt-0.5 text-primary shrink-0"
            />
            Ask a full question, e.g. “Can our robot contact an opponent while
            extending an intake?”
          </li>
          <li class="flex gap-2.5">
            <UIcon
              name="i-lucide-crosshair"
              class="size-4 mt-0.5 text-primary shrink-0"
            />
            Are specific about the scenario, robot behavior, or match situation.
          </li>
          <li class="flex gap-2.5">
            <UIcon
              name="i-lucide-layers"
              class="size-4 mt-0.5 text-primary shrink-0"
            />
            Need context that spans several rules.
          </li>
        </ul>
      </section>
    </UContainer>
  </div>
</template>

<script setup>
const route = useRoute();
const validYears = useYears();
if (!validYears.includes(route.params.year)) {
  await navigateTo(`/${validYears[0]}`);
}

const year = ref(route.params.year);
const query = ref("");
const loading = ref(false);
const result = ref(null);
const errorMessage = ref("");

const yearNav = computed({
  get: () =>
    useYearsNav().find((value) => {
      return value.value === year.value;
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

const runAdvancedSearch = async () => {
  const trimmedQuery = query.value.trim();
  if (!trimmedQuery) {
    return;
  }

  errorMessage.value = "";
  result.value = null;
  loading.value = true;

  try {
    result.value = await $fetch("/api/advanced-search", {
      method: "POST",
      body: {
        query: trimmedQuery,
        year: year.value,
        sections: selectedSections.value,
      },
    });
    useTrackEvent("advanced_search");
  } catch (error) {
    errorMessage.value =
      error?.data?.statusMessage || error?.message || "Unknown error";
  } finally {
    loading.value = false;
  }
};

useSeoMeta({
  title: "Advanced Search",
});

const exampleQuestions = [
  "can I use two NEOs on one controller?",
  "what types of lasers can I use on my robot",
  "can I use a weird font on my bumpers",
  "can I use a 15a charger in the pits?",
  "what kind of defense can I play with my intake out?",
  "can I run 8 drive motors?",
];
const randomExample = ref("");
onMounted(() => {
  randomExample.value =
    exampleQuestions[Math.floor(Math.random() * exampleQuestions.length)];
});
</script>
