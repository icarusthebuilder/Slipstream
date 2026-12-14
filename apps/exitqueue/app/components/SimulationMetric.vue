<script setup lang="ts">
defineProps<{
  label: string
  value: number | null | undefined
  format: (value: number) => string
  empty?: string
  series?: 'stop' | 'exit'
}>()
</script>

<template>
  <div class="rounded-lg border p-3" :class="series === 'exit' ? 'border-series-1' : 'border-rule'">
    <p class="flex items-center gap-1.5 text-xs text-muted">
      <span v-if="series" class="h-2 w-2 rounded-full" :class="series === 'exit' ? 'bg-series-1' : 'bg-series-2'" />
      {{ label }}
    </p>
    <p class="num text-2xl font-semibold"><CountingValue :value="value" :format="format" :empty="empty" /></p>
    <p v-if="$slots.default" class="text-xs text-faint"><slot /></p>
  </div>
</template>
