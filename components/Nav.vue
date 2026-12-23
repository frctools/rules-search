<template>
  <header
    class="sticky top-0 z-50 w-full border-b border-default bg-default/75 backdrop-blur"
  >
    <UContainer
      class="flex items-center justify-between gap-3 h-(--ui-header-height)"
    >
      <NuxtLink
        class="flex items-baseline gap-2 font-display font-bold text-2xl text-highlighted"
        to="/"
      >
        FRCTools
        <span v-if="props.page" class="hidden md:inline">
          {{ props.page }}
        </span>
      </NuxtLink>

      <div class="flex items-center gap-1.5">
        <RulePalette
          v-if="!props.hideYear"
          :year="currentYear"
          :year-label="currentYearLabel"
        />
        <USelectMenu
          v-if="!props.hideYear"
          v-model="year"
          :items="validYears"
          :search-input="false"
          class="w-44 sm:w-52"
        >
          <template #leading="{ modelValue }">
            <span v-if="modelValue" class="size-5 text-center">
              {{ modelValue?.emoji }}
            </span>
          </template>
          <template #item-leading="{ item }">
            <span class="size-5 text-center">{{ item.emoji }}</span>
          </template>
        </USelectMenu>
        <UColorModeButton />
      </div>
    </UContainer>
  </header>
</template>

<script setup lang="ts">
const validYears = useYearsNav();
const year = defineModel<{ value: string } | undefined>();
const route = useRoute();

const currentYear = computed(
  () =>
    year.value?.value ?? (route.params.year as string) ?? validYears[0].value,
);
const currentYearLabel = computed(
  () =>
    validYears.find((y) => y.value == currentYear.value)?.label ??
    currentYear.value,
);

watch(year, async (value) => {
  if (!value) return;

  const subpage = route.path.match(/^\/[^/]+\/(advanced|manual)(\/|$)/)?.[1];
  await navigateTo(`/${value.value}${subpage ? `/${subpage}` : ""}`);
});

const props = defineProps<{
  hideYear?: boolean;
  page?: string;
}>();
</script>
