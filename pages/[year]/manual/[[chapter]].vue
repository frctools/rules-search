<template>
  <div>
    <Nav v-model="yearNav" page="Manual" />
    <UContainer v-if="data && chapter">
      <UPage>
        <template #left>
          <UPageAside>
            <nav aria-label="Manual chapters">
              <p
                class="mb-3 text-xs font-semibold uppercase tracking-wider text-muted"
              >
                {{ yearNav?.label ?? year }}
              </p>
              <ul class="flex flex-col gap-0.5">
                <li v-for="c in data.chapters" :key="c.slug">
                  <NuxtLink
                    :to="`/${year}/manual/${c.slug}`"
                    class="flex gap-2 rounded-md px-2 py-1.5 text-sm transition-colors"
                    :class="
                      c.slug == chapter.slug
                        ? 'bg-primary/10 font-medium text-primary'
                        : 'text-muted hover:bg-elevated/60 hover:text-highlighted'
                    "
                  >
                    <span
                      class="w-5 shrink-0 text-right tabular-nums opacity-70"
                      >{{ c.number }}</span
                    >
                    <span class="min-w-0">{{ c.name }}</span>
                  </NuxtLink>
                  <ul
                    v-if="c.slug == chapter.slug && c.sections.length"
                    class="my-1 ml-[1.15rem] flex flex-col border-l border-default"
                  >
                    <li v-for="s in c.sections" :key="s.name">
                      <a
                        :href="`#${manualAnchor({ name: s.name, type: 'section' })}`"
                        class="-ml-px block border-l py-1 pr-2 text-[0.8125rem] leading-snug transition-colors"
                        :class="[
                          s.depth > 1 ? 'pl-6' : 'pl-3',
                          activeSection == s.name
                            ? 'border-primary text-highlighted'
                            : 'border-transparent text-muted hover:border-accented hover:text-default',
                        ]"
                      >
                        <span class="tabular-nums opacity-60">{{
                          s.name
                        }}</span>
                        {{ s.title }}
                      </a>
                    </li>
                  </ul>
                </li>
              </ul>
            </nav>
          </UPageAside>
        </template>

        <div class="flex flex-col gap-8 py-6 lg:py-8">
          <USelectMenu
            :model-value="chapter.slug"
            :items="chapterItems"
            value-key="value"
            :search-input="false"
            icon="i-lucide-list"
            class="w-full lg:hidden"
            @update:model-value="
              (slug) => navigateTo(`/${year}/manual/${slug}`)
            "
          />

          <UAlert
            v-if="year != useYearsNav()[0].value && !year.includes('ftc')"
            icon="i-lucide-history"
            color="warning"
            variant="subtle"
            :title="`You're reading the ${year} manual`"
            :actions="[
              {
                label: 'Read the latest',
                to: `/${useYearsNav()[0].value}/manual`,
                color: 'warning',
                variant: 'outline',
              },
            ]"
            orientation="horizontal"
          />

          <div class="border-b border-default pb-8">
            <PageHeading :description="counts">
              <template v-if="chapter.number" #eyebrow>
                <span
                  class="rounded-md bg-primary/10 px-2 py-0.5 text-sm font-semibold text-primary"
                >
                  Chapter {{ chapter.number }}
                </span>
              </template>
              <template #title>{{ chapter.name }}</template>
              <template #actions>
                <UButton
                  :to="`/${year}`"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-search"
                  label="Search"
                />
              </template>
            </PageHeading>
          </div>

          <article class="flex flex-col gap-6">
            <template v-for="entry in entries" :key="entry.id">
              <RenderHtml
                v-if="entry.type == 'section' && entry.depth == 0"
                :html="entry.body"
                size="lg"
              />
              <section
                v-else-if="entry.type == 'section'"
                :id="entry.anchor"
                class="flex scroll-mt-[calc(var(--ui-header-height)+1.5rem)] flex-col gap-4"
                :class="entry.depth > 1 ? 'pt-2' : 'pt-6 first:pt-0'"
              >
                <component
                  :is="`h${Math.min(entry.depth + 1, 6)}`"
                  class="group flex items-baseline gap-3 font-display font-bold tracking-tight text-highlighted text-balance"
                  :class="
                    entry.depth > 1
                      ? 'text-lg sm:text-xl'
                      : 'text-2xl sm:text-[1.75rem]'
                  "
                >
                  <span class="shrink-0 tabular-nums text-muted">{{
                    entry.name
                  }}</span>
                  <a
                    :href="`#${entry.anchor}`"
                    class="hover:text-primary transition-colors"
                    >{{ entry.title }}</a
                  >
                </component>
                <RenderHtml v-if="entry.body" :html="entry.body" size="lg" />
              </section>

              <div
                v-else
                :id="entry.anchor"
                class="-mx-4 scroll-mt-[calc(var(--ui-header-height)+1.5rem)] rounded-lg px-4 py-3 transition-colors"
                :class="
                  route.hash == `#${entry.anchor}`
                    ? 'bg-primary/5 ring-1 ring-primary/30'
                    : ''
                "
              >
                <div v-if="entry.title" class="mb-2 flex items-baseline gap-3">
                  <NuxtLink
                    :to="`/${year}/rule/${entry.name}`"
                    class="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-sm font-semibold text-primary hover:bg-primary/15"
                    :title="`Open ${entry.name}`"
                  >
                    {{ entry.name }}
                  </NuxtLink>
                  <component
                    :is="`h${Math.min(entry.depth + 2, 6)}`"
                    class="text-[1.0625rem] font-semibold leading-snug text-highlighted text-pretty"
                  >
                    {{ entry.title }}
                  </component>
                </div>
                <RenderHtml
                  :html="entry.text"
                  :headless="!!entry.title"
                  size="lg"
                />
              </div>
            </template>
          </article>

          <nav
            class="grid gap-3 border-t border-default pt-8 sm:grid-cols-2"
            aria-label="Chapters"
          >
            <NuxtLink
              v-if="prev"
              :to="`/${year}/manual/${prev.slug}`"
              class="group flex flex-col gap-1 rounded-lg border border-default px-4 py-3 transition-colors hover:bg-elevated/60"
            >
              <span class="flex items-center gap-1 text-xs text-muted">
                <UIcon name="i-lucide-arrow-left" class="size-3.5" /> Previous
              </span>
              <span
                class="font-medium text-highlighted group-hover:text-primary"
                >{{ prev.name }}</span
              >
            </NuxtLink>
            <span v-else class="hidden sm:block" />
            <NuxtLink
              v-if="next"
              :to="`/${year}/manual/${next.slug}`"
              class="group flex flex-col items-end gap-1 rounded-lg border border-default px-4 py-3 text-right transition-colors hover:bg-elevated/60"
            >
              <span class="flex items-center gap-1 text-xs text-muted">
                Next <UIcon name="i-lucide-arrow-right" class="size-3.5" />
              </span>
              <span
                class="font-medium text-highlighted group-hover:text-primary"
                >{{ next.name }}</span
              >
            </NuxtLink>
          </nav>
        </div>
      </UPage>
    </UContainer>

    <UContainer v-else class="py-12">
      <UEmpty
        icon="i-lucide-book-x"
        title="Manual unavailable"
        :description="`We couldn't load the ${year} manual.`"
        variant="naked"
        :actions="[
          {
            label: 'Search the manual',
            icon: 'i-lucide-search',
            variant: 'subtle',
            to: `/${year}`,
          },
        ]"
        class="py-12"
      />
    </UContainer>
  </div>
</template>

<script setup>
import { useEventListener } from "@vueuse/core";

const route = useRoute();
const validYears = useYears();
if (!validYears.includes(route.params.year)) {
  await navigateTo(`/${validYears[0]}/manual`);
}
const year = ref(route.params.year);
const yearNav = computed({
  get: () => useYearsNav().find((val) => val.value == year.value),
  set: (value) => {
    year.value = value.value;
  },
});

const { data } = await useFetch("/api/manual", {
  query: { year: year.value, chapter: route.params.chapter || undefined },
});

const chapter = computed(() =>
  data.value?.chapters.find((c) => c.slug == data.value.chapter),
);
if (
  route.params.chapter &&
  data.value &&
  data.value.chapter != route.params.chapter
) {
  await navigateTo(`/${year.value}/manual/${data.value.chapter}`, {
    replace: true,
  });
}
const plural = (n, word) => `${n} ${word}${n == 1 ? "" : "s"}`;
const counts = computed(() =>
  [
    chapter.value.rules && plural(chapter.value.rules, "rule"),
    chapter.value.sections.length &&
      plural(chapter.value.sections.length, "section"),
  ]
    .filter(Boolean)
    .join(" · "),
);
const chapterIndex = computed(
  () => data.value?.chapters.indexOf(chapter.value) ?? -1,
);
const prev = computed(() =>
  chapterIndex.value > 0 ? data.value.chapters[chapterIndex.value - 1] : null,
);
const next = computed(
  () => data.value?.chapters[chapterIndex.value + 1] ?? null,
);
const chapterItems = computed(
  () =>
    data.value?.chapters.map((c) => ({
      label: c.number ? `${c.number}. ${c.name}` : c.name,
      value: c.slug,
    })) ?? [],
);

const entries = computed(() => {
  let depth = 0;
  return (data.value?.entries ?? []).map((entry) => {
    if (entry.type == "section") {
      depth = entry.name.split(".").length - 1;
      const heading = sectionHeading(entry.text);
      return {
        ...entry,
        depth,
        anchor: manualAnchor(entry),
        title: heading?.title ?? entry.name,
        body: heading ? heading.body : entry.text,
      };
    }
    return {
      ...entry,
      depth,
      anchor: manualAnchor(entry),
      title: ruleHeading(entry.text)?.title,
    };
  });
});

const scrollToHash = () => {
  if (!route.hash) return;
  document
    .getElementById(decodeURIComponent(route.hash.slice(1)))
    ?.scrollIntoView({ block: "start" });
};
onMounted(async () => {
  await nextTick();
  requestAnimationFrame(() => requestAnimationFrame(scrollToHash));
});

const activeSection = ref(null);
const updateActive = () => {
  const offset =
    (parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--ui-header-height",
      ),
    ) || 64) + 32;
  let current = null;
  for (const s of chapter.value?.sections ?? []) {
    const el = document.getElementById(
      manualAnchor({ name: s.name, type: "section" }),
    );
    if (!el) continue;
    if (el.getBoundingClientRect().top - offset > 0) break;
    current = s.name;
  }
  activeSection.value = current;
};
let frame = 0;
useEventListener(
  "scroll",
  () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(updateActive);
  },
  { passive: true },
);
onMounted(updateActive);

const title = computed(() =>
  chapter.value
    ? `${chapter.value.number ? `${chapter.value.number}. ` : ""}${chapter.value.name}`
    : "Manual",
);
useSeoMeta({
  title: () => `${title.value} | ${yearNav.value?.label ?? year.value} Manual`,
  ogTitle: () =>
    `${title.value} | ${yearNav.value?.label ?? year.value} Manual`,
  description: () =>
    `Read ${chapter.value?.name ?? "the manual"} from the ${yearNav.value?.label ?? year.value} game manual.`,
});
</script>
