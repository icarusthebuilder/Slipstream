<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from '~/composables/useSession.ts'
import WalletAccess from '~/components/WalletAccess.vue'
import { demoTrendingPools } from '~/utils/demoTrendingPools.ts'

const route = useRoute()
const session = useSession()

/**
 * Plans and the paper portfolio belong to a wallet (`definePageMeta({ walletOnly: true })`).
 * Until one is connected the page is not mounted at all, so it makes no requests; the navigation
 * itself never waits on the wallet dialog (a direct visit or reload renders right away).
 */
const sessionKnown = computed(() => session.state.loaded || session.state.offline)
const demoBuilder = computed(() => import.meta.dev && route.name === 't-mint-plan'
  && route.query.market === 'demo' && demoTrendingPools.some(pool => pool.mint === route.params.mint))
const demoMonitor = computed(() => import.meta.dev && route.name === 'plans-id'
  && route.query.market === 'demo' && demoTrendingPools.some(pool => `demo-${pool.mint}` === route.params.id))
const demoPortfolio = computed(() => import.meta.dev && route.name === 'portfolio' && route.query.market === 'demo')
const gated = computed(() => route.meta.walletOnly === true && !demoBuilder.value && !demoMonitor.value && !demoPortfolio.value && !session.wallet.value)
const destination = computed(() => {
  if (route.name === 'portfolio') return 'portfolio'
  return route.name === 't-mint-plan' ? 'builder' : 'monitor'
})
const back = computed(() => (typeof route.params.mint === 'string' ? `/t/${route.params.mint}` : '/'))
</script>

<template>
  <AppShell>
    <WalletAccess v-if="gated" :key="destination" :destination="destination" :ready="sessionKnown" :back="back" />
    <slot v-else />
  </AppShell>
</template>
