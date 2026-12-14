<script setup lang="ts">
import type { ExitQueue, LiquidityMap, SimRequest, SimResult, TokenHeader } from '@eq/shared'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, ApiRequestError } from '~/utils/client.ts'
import Attribution from '~/components/Attribution.vue'
import ExitScoreBadge from '~/components/ExitScoreBadge.vue'
import LiquidityMapView from '~/components/LiquidityMap.vue'
import PageState from '~/components/PageState.vue'
import QueueBars from '~/components/QueueBars.vue'
import SimulatorPanel from '~/components/SimulatorPanel.vue'
import Sparkline from '~/components/Sparkline.vue'
import StatTile from '~/components/StatTile.vue'
import { age, num, pct, price, solscan, usd, signClass } from '~/utils/format.ts'
import { vSeriesReveal } from '~/utils/visibleTween.ts'
import { useApi } from '~/composables/useApi.ts'

definePageMeta({ title: 'Token' })

const route = useRoute()
const router = useRouter()
const mint = computed(() => String(route.params.mint))
const demoModule = import.meta.dev && route.query.market === 'demo' ? await import('~/utils/demoTokenDetail.ts') : null
const snapshot = demoModule?.createDemoTokenDetail(mint.value)
const preview = snapshot && demoModule ? (request: SimRequest) => demoModule.simulateDemo(snapshot, request) : undefined
const detail = ref<HTMLElement | null>(null)
usePageReveal(detail)
const header = useApi(async () => {
  if (snapshot) return snapshot.header
  const address = mint.value
  try {
    return await api<TokenHeader>(`/tokens/${address}`, { timeoutMs: 45_000 })
  } catch (err) {
    // A pool address (from a GeckoTerminal or DexScreener link) is not a token: move to its token.
    if (!(err instanceof ApiRequestError) || err.status !== 404) throw err
    const resolved = await api<{ mint: string }>(`/resolve/${address}`, { timeoutMs: 20_000 }).catch(() => null)
    if (!resolved || resolved.mint === address) throw err
    await router.replace(`/t/${resolved.mint}`)
    return new Promise<TokenHeader>(() => {}) // the route change reloads the header for the token
  }
})
// The rest loads once the token is known to exist (the server then answers from the same market
// snapshot, so this costs no extra upstream calls); a wrong address makes one request, not four.
const afterHeader = <T,>(load: () => Promise<T>) => () => (header.data.value ? load() : new Promise<T>(() => {}))
const liquidity = useApi(afterHeader(async () => snapshot ? snapshot.liquidity : api<LiquidityMap>(`/tokens/${mint.value}/liquidity`, { timeoutMs: 45_000 })))
const queue = useApi(afterHeader(async () => snapshot ? snapshot.queue : api<ExitQueue>(`/tokens/${mint.value}/queue`, { timeoutMs: 45_000 })))
const chart = useApi(afterHeader(async () => snapshot ? { points: snapshot.points } : api<{ points: [number, number][] }>(`/tokens/${mint.value}/chart`, { timeoutMs: 45_000 })))
const poolShares = computed(() =>
  [...(liquidity.data.value?.pools ?? [])].filter(pool => pool.share > 0)
    .sort((left, right) => right.share - left.share),
)
const points = computed(() => (chart.data.value?.points ?? []).map(([t, close]) => ({ t, close })))
const sim = ref<SimResult | null>(null)
/** Some token images point at dead hosts: hide the broken icon instead of showing it. */
const imageFailed = ref(false)
const h = computed(() => header.data.value)

const flags = computed(() => {
  const x = h.value
  if (!x) return []
  const out: { text: string; bad: boolean }[] = []
  if (x.mintAuthority) out.push({ text: 'Mint authority active: supply can grow', bad: true })
  if (x.freezeAuthority) out.push({ text: 'Freeze authority active: wallets can be frozen', bad: true })
  if ((x.devHoldingPct ?? 0) > 5) out.push({ text: `Developer holds ${pct(x.devHoldingPct)}`, bad: true })
  if (!out.length && (x.top10Pct ?? 0) <= 40 && (x.ageHours ?? 24) >= 24) out.push({ text: 'No authority or concentration red flags', bad: false })
  return out
})
</script>

<template>
  <PageState :loading="header.loading.value" :error="header.error.value" loading-text="Reading pools, holders and trades from CoinGecko…">
    <div v-if="h" ref="detail" class="token-detail">
      <section class="token-cover">
        <div class="token-identity" data-reveal>
          <p class="token-network">Solana <DemoDataLabel v-if="snapshot" /></p>
          <h1><img v-if="h.image && !imageFailed" :src="h.image" alt="" @error="imageFailed = true" />{{ h.symbol }}</h1>
          <p class="token-name">{{ h.name }}</p>
          <div class="token-price"><strong><CountingValue :value="h.priceUsd" :format="price" /></strong>
            <span :class="signClass(h.priceChange24hPct)"><CountingValue :value="h.priceChange24hPct" :format="v => pct(v, { signed: true })" /> · 24h</span>
          </div>
          <div class="token-trend">
            <Sparkline v-if="points.length >= 2" :points="points" :width="220" :height="42" />
            <span v-else>{{ chart.loading.value ? 'Loading chart...' : 'Chart unavailable' }}</span>
          </div>
          <a class="token-address" :href="solscan('token', h.mint)" target="_blank" rel="noopener">{{ h.mint }} ↗</a>
        </div>
        <div class="token-reserve" data-reveal>
          <p>Liquidity</p>
          <strong><CountingValue :value="h.liquidityUsd" :format="v => usd(v, { compact: true })" /></strong>
          <template v-if="poolShares[0]">
            <div v-series-reveal class="token-pool-mix" aria-hidden="true">
              <span v-for="pool in poolShares" :key="pool.address" :style="{ flexGrow: pool.share }"></span>
            </div>
            <p class="token-pool-caption">{{ poolShares[0].dex }} holds {{ Math.round(poolShares[0].share * 100) }}% of reserves</p>
          </template>
          <p v-else class="token-pool-caption">{{ liquidity.loading.value ? 'Reading pool reserves...' : 'Pool breakdown unavailable' }}</p>
        </div>
        <div class="token-outlook" data-reveal>
          <div class="token-score"><p>Exit Score</p><ExitScoreBadge count :score="sim?.exitScore ?? h.exitScore" size="lg" /></div>
          <NuxtLink :to="{ path: `/t/${mint}/plan`, query: snapshot ? { market: 'demo' } : {} }" class="token-action">Build an exit plan <span aria-hidden="true">↗</span></NuxtLink>
        </div>
      </section>
      <section class="token-stats">
        <StatTile data-reveal label="24h volume"><CountingValue :value="h.volume24hUsd" :format="v => usd(v, { compact: true })" /></StatTile>
        <StatTile data-reveal label="Market cap"><CountingValue :value="h.marketCapUsd ?? h.fdvUsd" :format="v => usd(v, { compact: true })" /></StatTile>
        <StatTile data-reveal label="Holders"><CountingValue :value="h.holders" :format="v => num(Math.round(v))" /></StatTile>
        <StatTile data-reveal label="Top 10 hold" :note="(h.top10Pct ?? 0) > 40 ? 'High concentration' : undefined"><CountingValue :value="h.top10Pct" :format="pct" /></StatTile>
        <StatTile data-reveal label="Age" :note="h.ageHours !== null && h.ageHours < 24 ? 'Under 24 hours old' : undefined"><CountingValue :value="h.ageHours" :format="age" /></StatTile>
      </section>
      <ul v-if="flags.length || h.accuracy === 'reduced'" data-reveal class="mt-3 flex flex-wrap gap-2 text-xs">
        <li v-for="f in flags" :key="f.text" class="chip">
          <span aria-hidden="true">{{ f.bad ? '⚠' : '✓' }}</span>{{ f.text }}
        </li>
        <li v-if="h.accuracy === 'reduced'" class="chip"><span aria-hidden="true">⚠</span>Reduced accuracy: holder PnL not available yet</li>
      </ul>

      <!-- Simulator + liquidity -->
      <div class="token-workspace">
        <div class="token-simulator" data-reveal>
          <SimulatorPanel :preview="preview" :mint="mint" :symbol="h.symbol" @result="sim = $event" />
          <Attribution v-if="!snapshot" compact />
        </div>

        <section data-reveal class="card token-depth">
          <PageState :loading="liquidity.loading.value" :error="liquidity.error.value">
            <LiquidityMapView :demo="!!snapshot" v-if="liquidity.data.value" :map="liquidity.data.value" />
          </PageState>
        </section>
        <section data-reveal class="card token-guide text-sm">
          <h3 class="font-semibold">What the Exit Score means</h3>
          <p class="mt-1 text-muted">
            0–100, from a $100 position with a −20% stop in the "insiders exit" scenario: how much worse than the stop
            you'd fill, how deep the pools are, and how much supply sits with likely sellers.
            <NuxtLink to="/methodology#exit-score" class="underline">Formula</NuxtLink>
          </p>
          <p class="mt-2 text-xs text-faint">≥ 70 easy exit · 40–69 caution · &lt; 40 hard exit</p>
        </section>

        <!-- Queue -->
        <section data-reveal class="card token-queue">
          <PageState :loading="queue.loading.value" :error="queue.error.value">
            <QueueBars v-if="queue.data.value" :queue="queue.data.value" />
          </PageState>
        </section>
      </div>
      <Attribution v-if="!snapshot" compact />
    </div>
  </PageState>
</template>

<style src="~/assets/css/token-detail.css"></style>
