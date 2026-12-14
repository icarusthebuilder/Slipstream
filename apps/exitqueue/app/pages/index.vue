<script setup lang="ts">
import type { TrendingToken } from '@eq/shared'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, ApiRequestError } from '~/utils/client.ts'
import { useHomeMotion } from '~/composables/useHomeMotion.ts'
import Attribution from '~/components/Attribution.vue'
import HomeMarketList from '~/components/HomeMarketList.vue'
import PageState from '~/components/PageState.vue'
import { useApi } from '~/composables/useApi.ts'
import { pct, usd } from '~/utils/format.ts'
import { parseMintInput } from '~/utils/parseMintInput.ts'

definePageMeta({ title: '' })

const router = useRouter()
const query = ref('')
const searchError = ref('')
const searching = ref(false)
const route = useRoute()
const demoMarket = computed(() => import.meta.dev && route.query.market !== 'live')
const trending = useApi(async () => {
  if (demoMarket.value) {
    const { demoTrendingPools } = await import('~/utils/demoTrendingPools.ts')
    return { items: demoTrendingPools }
  }
  return api<{ items: TrendingToken[] }>('/trending')
})

/** Links from GeckoTerminal and DexScreener carry the pool address: the server maps it to the token. */
async function go(): Promise<void> {
  if (searching.value) return
  const address = parseMintInput(query.value)
  if (!address) {
    searchError.value = 'Paste a Solana token mint address, or a GeckoTerminal, DexScreener or pump.fun link.'
    return
  }
  searchError.value = ''
  searching.value = true
  try {
    const { mint } = await api<{ mint: string }>(`/resolve/${address}`, { timeoutMs: 20_000 })
    await router.push(`/t/${mint}`)
  } catch (err) {
    searchError.value = err instanceof ApiRequestError ? err.message : 'Could not look up that address. Try again.'
  } finally {
    searching.value = false
  }
}

const home = ref<HTMLElement | null>(null)
useHomeMotion(home)

const featured = computed(() => trending.data.value?.items[0])
</script>

<template>
  <div ref="home" class="market-home">
    <section class="overview" aria-label="Market overview">
      <article class="portrait">
        <picture>
          <source media="(max-width: 640px)" srcset="/queue-portrait-mobile.webp" />
          <img src="/queue-portrait.webp" alt="" fetchpriority="high" />
        </picture>
        <div v-if="featured" class="quote"><b>{{ featured.symbol }}</b><span>24h {{ pct(featured.priceChange24hPct, { signed: true }) }}</span></div>
        <div class="portrait-copy">
          <h1>How deep is<br />your exit?</h1>
          <p class="mt-2 max-w-sm text-sm text-white">Explore Solana liquidity and estimate what your position could sell for.</p>
          <form class="address-form" @submit.prevent="go">
            <input v-model="query" aria-label="Token address or pool link" placeholder="Token address or pool link" :aria-invalid="!!searchError" :aria-describedby="searchError ? 'lookup-error' : undefined" />
            <button type="submit" :disabled="searching">{{ searching ? 'Looking up…' : 'Analyse' }}</button>
          </form>
          <p v-if="searchError" id="lookup-error" role="alert">{{ searchError }}</p>
        </div>
      </article>
      <article class="metric liquidity">
        <h2>Pool liquidity</h2>
        <span class="metric-symbol" aria-hidden="true">≋</span>
        <div class="ribbon" aria-hidden="true"><i v-for="n in 19" :key="n" :style="{ '--n': n }" /></div>
        <div class="reading"><strong>{{ usd(featured?.liquidityUsd, { compact: true }) }}</strong>
          <p>{{ featured ? featured.symbol + ' · ' + featured.dex : 'Trending Solana pool' }}</p></div>
      </article>
      <article class="metric impact">
        <h2>$1K buy impact</h2><span class="metric-symbol" aria-hidden="true">◎</span>
        <div class="orbit" aria-hidden="true"><i v-for="n in 9" :key="n" :style="{ '--n': n }" /></div>
        <div class="reading"><strong>{{ pct(featured?.buyImpact1kPct, { digits: 2 }) }}</strong>
          <p>Estimated price impact of a $1,000 buy.</p>
          <NuxtLink v-if="featured" class="queue-link" :to="`/t/${featured.mint}${demoMarket ? '?market=demo' : ''}`">Explore token <span aria-hidden="true">↗</span></NuxtLink></div>
      </article>
    </section>
    <section class="markets">
      <div class="flex items-baseline justify-between gap-3">
        <h2>Trending on Solana</h2>
        <DemoDataLabel v-if="demoMarket" />
      </div>
      <div v-if="trending.error.value" class="market-message" role="status">
        <p>Trending pools are unavailable.</p>
        <button type="button" @click="trending.reload">Try again ↻</button>
      </div>
      <PageState v-else :loading="trending.loading.value" :error="null" :empty="!trending.data.value?.items.length" empty-text="No trending pools right now.">
        <HomeMarketList :demo="demoMarket" :pools="trending.data.value?.items ?? []" />
        <Attribution v-if="!demoMarket" compact />
      </PageState>
    </section>
  </div>
</template>

<style src="~/assets/css/home.css"></style>
