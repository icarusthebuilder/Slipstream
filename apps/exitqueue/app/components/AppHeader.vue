<script setup lang="ts">
import { gsap } from 'gsap'
import { ref, onMounted, onBeforeUnmount } from 'vue'
import ConnectWallet from './ConnectWallet.vue'

const header = ref<HTMLElement | null>(null)
let motion: gsap.MatchMedia | undefined
onMounted(() => {
  motion = gsap.matchMedia()
  motion.add('(prefers-reduced-motion: no-preference)', () => {
    if (header.value) gsap.from(header.value, { opacity: 0, y: -6, duration: .48, clearProps: 'opacity,transform' })
  })
})
onBeforeUnmount(() => motion?.revert())

const links = [
  { to: '/portfolio', label: 'Portfolio' },
  { to: '/accuracy', label: 'Accuracy' },
  { to: '/methodology', label: 'Methodology' },
]
</script>

<template>
  <!-- Phones: logo and wallet on the first row, the links on a second row. -->
  <header ref="header" class="glass-nav flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
    <NuxtLink to="/" class="order-1 flex items-center gap-2 text-lg font-bold tracking-tight">
      <img src="/favicon.svg" alt="" class="h-6 w-6" />
      Slipstream
    </NuxtLink>
    <nav class="order-3 flex w-full items-center gap-5 text-sm text-muted sm:order-2 sm:ml-auto sm:w-auto">
      <NuxtLink v-for="link in links" :key="link.to" :to="link.to" class="hover:text-ink" active-class="text-ink font-semibold">
        {{ link.label }}
      </NuxtLink>
    </nav>
    <div class="order-2 sm:order-3"><ConnectWallet /></div>
  </header>
</template>

<style scoped>
.glass-nav {
  position: relative;
  z-index: 5;
  margin: 0;
  padding: 22px 2px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}
.glass-nav img { filter: grayscale(1) brightness(1.25); }
.glass-nav nav { margin-inline: auto; }
.glass-nav nav a { padding: 8px 12px; border-radius: 32px; }
.glass-nav nav a:hover { background: #252428; }
.glass-nav :deep(.btn) { border-radius: 100px; }
.glass-nav nav a[aria-current="page"] { color: var(--color-accent); }
@media (max-width: 750px) {
  .glass-nav { padding: 12px 0; }
  .glass-nav nav { justify-content: center; gap: 8px; }
}
@media (prefers-reduced-motion: no-preference) {
  .glass-nav :deep(:is(a,button)) { transition: transform .18s ease-out, filter .18s ease-out; }
  .glass-nav :deep(:focus-visible) { transform: translateY(-1px); filter: brightness(1.16); }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .glass-nav :deep(:is(a,button):hover) { transform: translateY(-1px); filter: brightness(1.16); }
}
</style>
