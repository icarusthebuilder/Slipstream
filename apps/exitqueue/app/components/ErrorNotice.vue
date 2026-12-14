<script setup lang="ts">
import { computed, ref } from 'vue'

const props = withDefaults(defineProps<{ statusCode?: number; recover?: () => void }>(), {
  statusCode: 404,
})
const page = ref<HTMLElement | null>(null)
const missing = computed(() => props.statusCode === 404)
usePageReveal(page)
</script>

<template>
  <div ref="page">
    <ArtworkCover variant="magenta" class="error-cover">
      <span class="error-code">{{ statusCode }}</span>
      <div class="error-panel" data-reveal>
        <h1>{{ missing ? 'Page not found' : 'Something went wrong' }}</h1>
        <p>{{ missing
          ? 'Check the link, or return to Slipstream to look up a Solana token.'
          : 'Return to Slipstream and try opening the page again.' }}</p>
        <div data-reveal>
          <button v-if="recover" class="btn btn-primary" @click="recover()">Back to Slipstream</button>
          <NuxtLink v-else to="/" class="btn btn-primary">Back to Slipstream</NuxtLink>
        </div>
      </div>
    </ArtworkCover>
  </div>
</template>

<style scoped>
.error-cover {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(1rem, 4vw, 4rem);
  min-height: clamp(25rem, 58vh, 36rem);
}
.error-code {
  grid-area: 1 / 2;
  justify-self: center;
  font-size: clamp(7rem, 16vw, 15rem);
  font-weight: 600;
  line-height: .92;
  letter-spacing: -.08em;
  font-variant-numeric: lining-nums tabular-nums;
}
.error-panel {
  grid-area: 1 / 1;
  max-width: 31rem;
  padding: clamp(1.25rem, 3vw, 3rem);
  background: var(--market-glass);
  backdrop-filter: var(--market-glass-blur);
  border: 1px solid var(--market-glass-border);
  border-radius: 20px;
}
.error-panel h1 {
  font-size: clamp(2.1rem, 4.5vw, 4.4rem);
  font-weight: 600;
  letter-spacing: -.055em;
  line-height: 1;
}
.error-panel p { margin: 1rem 0 1.5rem; max-width: 35ch; }
.error-panel .btn { min-height: 44px; border-radius: 99px; padding-inline: 1.2rem; }
@media (max-width: 700px) {
  .error-cover { grid-template-columns: minmax(0, 1fr); }
  .error-code, .error-panel { grid-area: auto; }
  .error-code { justify-self: end; }
}
</style>
