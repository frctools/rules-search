<template>
  <header class="flex flex-col gap-3">
    <div
      v-if="$slots.eyebrow"
      class="flex flex-wrap items-center gap-1.5 text-sm text-muted"
    >
      <slot name="eyebrow" />
    </div>
    <div
      class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div class="flex min-w-0 flex-col gap-2">
        <h1
          class="font-display text-3xl font-bold tracking-tight text-highlighted text-balance sm:text-4xl"
        >
          <slot name="title">{{ title }}</slot>
        </h1>
        <p
          v-if="description || $slots.description"
          class="text-base text-muted text-pretty"
        >
          <slot name="description">{{ description }}</slot>
        </p>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
defineProps<{ title?: string; description?: string }>();
</script>
