<script setup lang="ts">
import { vSeriesReveal } from '~/utils/visibleTween.ts'

defineProps<{ percentage: number; delay?: number; fillClass?: string }>()
</script>

<template>
  <span aria-hidden="true" class="block h-2 overflow-hidden rounded-full bg-raised">
    <span v-series-reveal="delay" class="block h-full rounded-full" :class="fillClass ?? 'bg-series-1'"
      :style="{ width: Math.max(0, Math.min(100, percentage)) + '%' }" />
  </span>
</template>
