<script setup lang="ts">
import { ref } from 'vue'
import ArtworkCover from './ArtworkCover.vue'
import { usePageReveal } from '~/composables/usePageReveal.ts'
import { useWallet } from '~/composables/useWallet.ts'

const destinations = {
  portfolio: {
    title: 'Open your paper portfolio',
    description: 'Sign a free, one-time message to view your positions and paper trading history.',
  },
  builder: {
    title: 'Build your exit plan',
    description: 'Sign a free, one-time message to set your position size and choose your exit levels.',
  },
  monitor: {
    title: 'Track your exit plan',
    description: 'Sign a free, one-time message to view your orders and follow your plan’s activity.',
  },
}

defineProps<{ destination: keyof typeof destinations; ready: boolean; back: string }>()
const panel = ref<HTMLElement | null>(null)
const wallet = useWallet()
usePageReveal(panel)
</script>

<template>
  <section ref="panel" aria-labelledby="access-title">
    <ArtworkCover variant="magenta" class="access-cover">
      <div class="access-copy">
        <h1 id="access-title" data-reveal>{{ destinations[destination].title }}</h1>
        <p data-reveal>{{ destinations[destination].description }}</p>
        <div class="access-actions" data-reveal>
          <template v-if="ready">
            <button class="btn access-connect" @click="wallet.requestWallet()">Connect wallet</button>
            <NuxtLink :to="back">{{ back === '/' ? 'Back to home' : 'Back to token' }}</NuxtLink>
          </template>
          <span v-else role="status">Checking wallet connection…</span>
        </div>
      </div>
    </ArtworkCover>
  </section>
</template>

<style scoped>
.access-cover {
  display: grid;
  align-items: end;
  min-height: clamp(28rem, 44vw, 38rem);
}
.access-copy {
  max-width: 35rem;
  padding: clamp(1.5rem, 3.5vw, 3rem);
  border: 1px solid var(--market-glass-border);
  border-radius: 1.5rem;
  background: var(--market-glass);
  backdrop-filter: var(--market-glass-blur);
}
h1 {
  font-size: clamp(2.5rem, 4.7vw, 4.6rem);
  line-height: .98;
  letter-spacing: -.055em;
  font-weight: 600;
  text-wrap: balance;
}
p { margin-top: 1.25rem; max-width: 38ch; line-height: 1.55; }
.access-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .5rem 1.25rem;
  margin-top: 1.6rem;
  min-height: 2.8rem;
}
.access-connect {
  min-height: 2.8rem;
  border-radius: 100px;
  padding-inline: 1.4rem;
  color: var(--market-action-ink);
  background: var(--market-action);
}
a { text-decoration: underline; text-underline-offset: .25em; }
@media (max-width: 600px) {
  .access-cover { padding: 9rem .75rem .75rem; }
  .access-copy { padding: 1.35rem; border-radius: 1rem; }
  .access-actions { flex-direction: column; align-items: stretch; justify-content: center; min-height: 6.1rem; text-align: center; }
  .access-actions a { align-content: center; min-height: 2.8rem; }
}
</style>
