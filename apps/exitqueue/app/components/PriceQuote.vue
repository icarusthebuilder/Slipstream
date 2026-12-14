<script setup lang="ts">
import { price } from '~/utils/format.ts'

defineProps<{ value: number | null | undefined }>()
</script>

<template>
  <section class="price-quote">
    <span><slot name="label">Current price</slot></span>
    <strong><CountingValue :value="value" :format="price" /></strong>
    <slot />
  </section>
</template>

<style scoped>
.price-quote { padding: 1.2rem; border: 1px solid var(--market-glass-border); border-radius: 18px; backdrop-filter: var(--market-glass-blur); background: var(--market-glass); }
</style>
