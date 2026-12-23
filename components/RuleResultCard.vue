<template>
  <UCard
    :ui="{
      root: 'group/card',
      header: 'px-4 py-3.5 sm:px-6',
      body: bodyHtml ? 'px-4 pt-0 pb-5 sm:px-6 sm:pt-0' : 'hidden',
    }"
    class="divide-y-0"
  >
    <template #header>
      <div class="flex items-start justify-between gap-3">
        <NuxtLink :to="href" class="group min-w-0 flex flex-col gap-1">
          <span class="flex items-center gap-1.5 text-xs">
            <span class="font-mono font-semibold text-primary">{{
              rule.name
            }}</span>
            <template v-if="section">
              <span class="text-dimmed">·</span>
              <span class="text-muted truncate">{{ section.name }}</span>
            </template>
          </span>
          <span
            class="text-base sm:text-lg font-semibold leading-snug text-highlighted text-pretty group-hover:text-primary transition-colors"
          >
            {{
              heading?.title ??
              section_?.title ??
              `${upperFirst(rule.type)} ${rule.name}`
            }}
          </span>
        </NuxtLink>
        <div class="-mr-2 flex shrink-0">
          <UTooltip text="Read in context">
            <UButton
              size="sm"
              color="neutral"
              variant="ghost"
              icon="i-lucide-book-open-text"
              aria-label="Read in context"
              :to="manualLink(year, rule)"
            />
          </UTooltip>
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-share-2"
            aria-label="Share rule"
            @click="share"
          />
        </div>
      </div>
    </template>
    <div
      v-if="bodyHtml"
      class="relative"
      :class="collapsed ? 'max-h-72 overflow-hidden' : ''"
    >
      <div ref="content">
        <RenderHtml
          :html="bodyHtml"
          :highlights="highlights"
          :headless="!!heading"
        />
      </div>
      <div
        v-if="collapsed"
        class="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-(--ui-bg) to-transparent"
      />
    </div>
    <UButton
      v-if="overflowing"
      variant="link"
      color="neutral"
      size="sm"
      class="mt-2 -ml-2.5"
      :trailing-icon="
        expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'
      "
      :label="expanded ? 'Show less' : 'Show full rule'"
      @click="expanded = !expanded"
    />
  </UCard>
</template>

<script setup lang="ts">
import { upperFirst } from "scule";
import { useResizeObserver } from "@vueuse/core";

const props = defineProps<{
  rule: {
    id: string;
    name: string;
    type: string;
    text: string;
    section?: string;
  };
  year: string;
  highlights?: string[];
}>();

const href = computed(() => `/${props.year}/rule/${props.rule.name}`);
const heading = computed(() => ruleHeading(props.rule.text));
const section = computed(() => parseSection(props.rule.section));
const section_ = computed(() =>
  heading.value ? null : sectionHeading(props.rule.text),
);
const bodyHtml = computed(() =>
  section_.value ? section_.value.body : props.rule.text,
);

const COLLAPSED_PX = 288;
const content = useTemplateRef<HTMLElement>("content");
const expanded = ref(false);
const overflowing = ref(false);
useResizeObserver(content, ([entry]) => {
  overflowing.value = entry.contentRect.height > COLLAPSED_PX + 48;
});
const collapsed = computed(() => overflowing.value && !expanded.value);

const toast = useToast();
const share = async () => {
  const url = `https://frctools.com${href.value}`;
  const shareData = {
    title: `${props.rule.name}: ${heading.value?.title ?? section_.value?.title ?? ""}`,
    url,
  };
  if (navigator.share && navigator.canShare?.(shareData)) {
    try {
      await navigator.share(shareData);
    } catch (err: Error | unknown) {
      if (err instanceof Error && err.name !== "AbortError")
        toast.add({
          title: "Share failed",
          icon: "i-lucide-x",
          duration: 2000,
        });
    }
  } else {
    await navigator.clipboard.writeText(url);
    toast.add({ title: "Link copied", icon: "i-lucide-check", duration: 2000 });
  }
};
</script>
