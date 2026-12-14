<script setup lang="ts">
defineProps<{ variant?: 'magenta' }>()
</script>

<template>
  <header class="artwork-cover" :class="{ 'artwork-cover--magenta': variant === 'magenta' }"><slot /></header>
</template>

<style scoped>
.artwork-cover {
  padding: clamp(1.4rem, 4vw, 3.5rem);
  border: 1px solid #62566a;
  border-radius: 28px;
  background: linear-gradient(95deg, #17141def 10%, #17141d33 84%), url('/exit-glass.webp') center var(--art-position, 50%) / cover;
}
.artwork-cover--magenta {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-color: var(--market-glass-border);
  color: var(--market-action);
  background: var(--market-magenta);
}
.artwork-cover--magenta::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: url('/exit-glass.webp') center 58% / cover;
  opacity: .38;
  mix-blend-mode: luminosity;
}
@media (max-width: 750px) {
  .artwork-cover { background-image: linear-gradient(105deg, #17141de6, #17141d55), url('/exit-glass-mobile.webp'); }
  .artwork-cover--magenta { background: var(--market-magenta); }
}
@media (max-width: 760px) {
  .artwork-cover--magenta::before { background-image: url('/exit-glass-mobile.webp'); }
}
</style>
