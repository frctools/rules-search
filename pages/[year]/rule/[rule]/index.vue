<template>
  <div>
    <Nav v-model="yearNav" page="Search" />
    <UContainer v-if="!error && data" class="py-6 flex flex-col gap-8">
      <UAlert
        v-if="year != useYearsNav()[0].value && !year.includes('ftc')"
        icon="i-lucide-history"
        color="warning"
        variant="subtle"
        :title="`You're viewing a rule from the ${year} manual`"
        :actions="[
          {
            label: 'See latest version',
            to: `/${useYearsNav()[0].value}/rule/${rule}`,
            color: 'warning',
            variant: 'outline',
          },
        ]"
        orientation="horizontal"
      />

      <div class="flex flex-col gap-6 border-b border-default pb-8">
        <UBreadcrumb :items="items" :ui="{ link: 'text-sm' }" />
        <PageHeading>
          <template #eyebrow>
            <span
              class="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-sm font-semibold text-primary"
            >
              {{ data.name }}
            </span>
          </template>
          <template #title>{{
            heading?.title ?? sectionEntry?.title ?? ruleTitle
          }}</template>
          <template #actions>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-book-open-text"
              label="Read in context"
              :to="manualLink(year, data)"
            />
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-link'"
              :label="copied ? 'Copied' : 'Copy link'"
              @click="copyLink"
            />
          </template>
        </PageHeading>
      </div>

      <article v-if="bodyHtml">
        <RenderHtml :html="bodyHtml" :headless="!!heading" size="lg" />
      </article>
      <p v-else class="text-muted">
        This section heading has no text of its own. See the rules that follow
        it
        <NuxtLink
          :to="manualLink(year, data)"
          class="text-primary hover:underline"
          >in the manual</NuxtLink
        >.
      </p>

      <section
        v-if="similarRules?.length"
        class="flex flex-col gap-3 border-t border-default pt-8"
      >
        <h2 class="text-xs font-semibold uppercase tracking-wider text-muted">
          Related rules
        </h2>
        <ul
          class="divide-y divide-default overflow-hidden rounded-lg border border-default"
        >
          <li v-for="similarRule in similarRules" :key="similarRule.id">
            <NuxtLink
              :to="`/${year}/rule/${similarRule.name}`"
              class="group flex items-start gap-4 px-4 py-3.5 transition-colors hover:bg-elevated/60"
            >
              <span
                class="w-12 shrink-0 pt-0.5 font-mono text-sm font-semibold text-primary"
              >
                {{ similarRule.name }}
              </span>
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  class="font-medium text-highlighted group-hover:text-primary transition-colors"
                >
                  {{
                    ruleHeading(similarRule.text)?.title ??
                    sectionHeading(similarRule.text)?.title ??
                    `${upperFirst(similarRule.type)} ${similarRule.name}`
                  }}
                </span>
                <span
                  v-if="similarRule.type == 'rule'"
                  class="line-clamp-2 text-sm text-muted"
                >
                  {{ ruleExcerpt(similarRule) }}
                </span>
              </span>
              <UIcon
                name="i-lucide-chevron-right"
                class="mt-1 size-4 shrink-0 text-dimmed transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </NuxtLink>
          </li>
        </ul>
      </section>
    </UContainer>

    <UContainer v-else class="py-12">
      <UEmpty
        icon="i-lucide-file-question"
        title="Rule not found"
        :description="`We couldn't find ${rule} in the ${year} manual.`"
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
import { upperFirst } from "scule";
const route = useRoute();
const validYears = useYears();
if (!validYears.includes(route.params.year)) {
  await navigateTo(`/${validYears[0]}`);
}
const year = ref(route.params.year);
const yearNav = computed({
  get: () =>
    useYearsNav().find((val) => {
      return val.value == year.value;
    }),
  set: (value) => {
    year.value = value.value;
  },
});

const rule = ref(route.params.rule);
const { data, status, error, clear } = await useFetch("/api/rule", {
  query: {
    year: year.value,
    query: rule.value,
  },
});

const { data: similarRules } = await useFetch("/api/similar", {
  query: {
    year: year.value,
    id: data.value?.id,
  },
  immediate: !!data.value?.id,
});

const heading = computed(() => ruleHeading(data.value?.text));
const section = computed(() => parseSection(data.value?.section));
const sectionEntry = computed(() =>
  heading.value ? null : sectionHeading(data.value?.text),
);
const bodyHtml = computed(() =>
  sectionEntry.value ? sectionEntry.value.body : data.value?.text,
);

const copied = ref(false);
const copyLink = async () => {
  await navigator.clipboard.writeText(
    `https://frctools.com/${year.value}/rule/${rule.value}`,
  );
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
};

const items = computed(() => [
  {
    label: yearNav.value?.label ?? year.value,
    to: `/${year.value}`,
    icon: "i-lucide-book-open",
  },
  ...(section.value
    ? [
        {
          label: section.value.number
            ? `${section.value.number}. ${section.value.name}`
            : section.value.name,
        },
      ]
    : []),
]);
const ruleTitle = data.value
  ? `${upperFirst(data.value.type)} ${data.value.name}`
  : `Rule ${rule.value}`;
const displayTitle = heading.value?.title ?? sectionEntry.value?.title;
const seoTitle = displayTitle
  ? `${data.value.name}: ${displayTitle}`
  : ruleTitle;
useSeoMeta({
  title: seoTitle,
  ogTitle: seoTitle,
  ogImage: data.value?.additionalContent?.find((x) => x?.type == "image")?.src,
  description: data.value ? ruleExcerpt(data.value) : undefined,
  ogDescription: data.value ? ruleExcerpt(data.value) : undefined,
  ogSiteName: "FRCTools",
  ogType: "article",
  themeColor: "#56a1db",
});
useHead({
  link: [
    {
      rel: "discord:component-embed",
      type: "application/json",
      href: `${useRequestURL().origin}/api/discord-embed?year=${year.value}&query=${data.value?.name ?? rule.value}`,
    },
  ],
});
</script>

<style></style>
