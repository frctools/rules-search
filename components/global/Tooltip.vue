<script setup lang="ts">
const props = defineProps<{
  label: string;
}>();
</script>

<template>
  <UTooltip :text="props.label">
    <span class="rule-term"><slot /></span>
  </UTooltip>
</template>
