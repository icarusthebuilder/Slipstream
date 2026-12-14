<script setup lang="ts">
import { ref, watch } from 'vue'
import { gsap } from 'gsap'
import { playWhenVisible } from '~/utils/visibleTween.ts'
import Attribution from './Attribution.vue'
const footer = ref<HTMLElement | null>(null)
watch(footer, (element, _, cleanup) => {
  if (element) cleanup(playWhenVisible(element, () => gsap.from(element, {
    opacity: 0, y: 12, duration: .48, clearProps: 'opacity,transform',
  })))
}, { flush: 'post' })
</script>

<template>
  <footer ref="footer" class="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-6">
    <Attribution />
    <p class="text-xs text-faint">
      Simulations, not predictions. Not financial advice. Paper trading by default.
      <NuxtLink to="/methodology" class="underline hover:text-muted">How Slipstream models an exit</NuxtLink>
    </p>
  </footer>
</template>
