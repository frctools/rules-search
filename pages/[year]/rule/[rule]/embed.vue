<template>
  <div ref="root" class="p-px">
    <article
      v-if="data"
      class="overflow-hidden rounded-lg border border-default bg-default"
    >
      <header class="flex items-start gap-3 px-4 pt-3.5 pb-2">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <div class="flex min-w-0 items-center gap-2 text-xs text-muted">
            <span
              class="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono font-semibold text-primary"
            >
              {{ data.name }}
            </span>
            <span v-if="sectionLabel" class="truncate">{{ sectionLabel }}</span>
          </div>
          <a
            :href="rulePath"
            target="_blank"
            rel="noopener"
            class="font-display text-lg font-bold leading-snug text-highlighted text-balance transition-colors hover:text-primary"
          >
            {{ title }}
          </a>
        </div>
        <UTooltip text="Open on FRCTools">
          <UButton
            :to="rulePath"
            external
            target="_blank"
            icon="i-lucide-square-arrow-out-up-right"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="Open on FRCTools"
          />
        </UTooltip>
      </header>

      <div class="relative">
        <div
          class="overflow-hidden px-4 transition-[max-height] duration-300 ease-out"
          :style="{
            maxHeight: overflowing
              ? `${expanded ? contentHeight : COLLAPSED_HEIGHT}px`
              : undefined,
          }"
        >
          <div ref="content">
            <RenderHtml
              v-if="bodyHtml"
              :html="bodyHtml"
              :headless="!!heading"
              size="sm"
            />
            <p v-else class="text-sm text-muted">
              This section heading has no text of its own.
            </p>
          </div>
        </div>
        <div
          v-if="overflowing"
          class="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-(--ui-bg) to-transparent transition-opacity duration-300"
          :class="expanded ? 'opacity-0' : 'opacity-100'"
        />
      </div>

      <footer
        class="mt-3 flex items-center justify-between gap-2 border-t border-default px-2 py-1.5"
      >
        <UButton
          v-if="overflowing"
          :label="expanded ? 'Show less' : 'Show full rule'"
          :trailing-icon="
            expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'
          "
          color="neutral"
          variant="ghost"
          size="xs"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        />
        <span v-else />
        <a
          :href="searchUrl"
          target="_blank"
          rel="noopener"
          class="px-2 text-xs text-muted transition-colors hover:text-primary"
        >
          {{ yearLabel }} · <span class="font-display font-bold">FRCTools</span>
        </a>
      </footer>
    </article>

    <div
      v-else
      class="flex items-center gap-3 rounded-lg border border-default bg-default px-4 py-3"
    >
      <UIcon name="i-lucide-file-question" class="size-5 shrink-0 text-muted" />
      <p class="min-w-0 flex-1 text-sm text-muted">
        Couldn't find
        <span class="font-mono font-semibold text-highlighted">{{ rule }}</span>
        in the {{ yearLabel }}.
      </p>
      <UButton
        :to="searchUrl"
        target="_blank"
        label="Search"
        color="neutral"
        variant="outline"
        size="xs"
      />
    </div>
  </div>
</template>

<script setup>
import { upperFirst } from "scule";
import { useResizeObserver } from "@vueuse/core";

definePageMeta({
  middleware: (to) => {
    if (to.query.theme == "light" || to.query.theme == "dark") {
      to.meta.colorMode = to.query.theme;
    }
  },
});

const COLLAPSED_HEIGHT = 240;
const OVERFLOW_SLACK = 48;

const route = useRoute();
const year = String(route.params.year);
const rule = String(route.params.rule);
const origin = useRequestURL().origin;

const { data } = await useFetch("/api/rule", {
  query: { year, query: rule },
});

const yearEntry = useYearsNav().find((y) => y.value == year);
const yearLabel = `${year.includes("ftc") ? "FTC " : ""}${yearEntry?.label.replace(" - ", " ") ?? year} manual`;
const rulePath = `/${year}/rule/${data.value?.name ?? rule}`;
const searchUrl = `/${useYears().includes(year) ? year : ""}`;

const heading = computed(() => ruleHeading(data.value?.text));
const sectionEntry = computed(() =>
  heading.value ? null : sectionHeading(data.value?.text),
);
const bodyHtml = computed(() =>
  sectionEntry.value ? sectionEntry.value.body : data.value?.text,
);
const sectionLabel = computed(() => {
  const s = parseSection(data.value?.section);
  return s ? (s.number ? `${s.number}. ${s.name}` : s.name) : null;
});
const title = computed(
  () =>
    heading.value?.title ??
    sectionEntry.value?.title ??
    (data.value ? `${upperFirst(data.value.type)} ${data.value.name}` : rule),
);

const content = useTemplateRef("content");
const contentHeight = ref(0);
const expanded = ref(false);
const overflowing = computed(
  () => contentHeight.value > COLLAPSED_HEIGHT + OVERFLOW_SLACK,
);
useResizeObserver(content, () => {
  contentHeight.value = content.value?.offsetHeight ?? 0;
});

const root = useTemplateRef("root");
const postHeight = () => {
  if (!root.value || window.parent === window) return;
  window.parent.postMessage(
    String(Math.ceil(root.value.getBoundingClientRect().height)),
    "*",
  );
};
useResizeObserver(root, postHeight);
onMounted(postHeight);

useHead({
  htmlAttrs: { class: "frctools-embed" },
  base: { target: "_blank" },
  link: [{ rel: "canonical", href: `${origin}${rulePath}` }],
});
useSeoMeta({
  title: data.value ? `${data.value.name}: ${title.value}` : `Rule ${rule}`,
  robots: "noindex",
});
</script>

<style>
html.frctools-embed,
html.frctools-embed body {
  background: transparent;
}
</style>
