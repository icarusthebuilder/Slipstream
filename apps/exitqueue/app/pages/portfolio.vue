<script setup lang="ts">
import type { Portfolio } from '@eq/shared'
import { computed, ref } from 'vue'
import { vSeriesReveal } from '~/utils/visibleTween.ts'
import { useRoute } from 'vue-router'
import { usePageReveal } from '~/composables/usePageReveal.ts'
import { useApi } from '~/composables/useApi.ts'
import { api } from '~/utils/client.ts'
import { createDemoPortfolio } from '~/utils/demoPortfolio.ts'
import { ago, pct, price, usd, signClass } from '~/utils/format.ts'

definePageMeta({ title: 'Paper portfolio', walletOnly: true })

const route = useRoute()
const demo = computed(() => import.meta.dev && route.query.market === 'demo')
const { data: portfolio, error, loading } = useApi(async () =>
  demo.value ? createDemoPortfolio() : api<Portfolio>('/paper/portfolio'))
const page = ref<HTMLElement | null>(null)
usePageReveal(page)

const partial = computed(() => portfolio.value?.positions.some(p => p.markPriceUsd == null || p.valueUsd == null))
const positionsValue = computed(() => portfolio.value?.positions.reduce((sum, position) =>
  sum + (position.markPriceUsd == null ? 0 : position.valueUsd ?? 0), 0) ?? 0)
const equity = computed(() => (portfolio.value?.cashUsd ?? 0) + positionsValue.value)
const cashShare = computed(() => portfolio.value && equity.value > 0 && !partial.value
  ? portfolio.value.cashUsd / equity.value * 100 : null)
const totalReturn = computed(() => portfolio.value && portfolio.value.startingCashUsd > 0 && !partial.value
  ? (equity.value / portfolio.value.startingCashUsd - 1) * 100 : null)
const planLink = (id: string) => ({ path: `/plans/${id}`, query: demo.value ? { market: 'demo' } : {} })
</script>

<template>
  <PageState :loading="loading" :error="error">
    <div v-if="portfolio" ref="page" class="portfolio">
      <ArtworkCover class="portfolio-cover">
        <div class="portfolio-balance">
          <div class="portfolio-title" data-reveal><h1>Paper portfolio</h1><DemoDataLabel v-if="demo" /></div>
          <p data-reveal>{{ partial ? 'Equity · partial valuation' : 'Total equity' }}</p>
          <strong class="portfolio-total"><CountingValue :value="equity" :format="usd" :delay=".12" /></strong>
          <dl data-reveal class="portfolio-performance">
            <div><dt>Realized PnL</dt><dd :class="signClass(portfolio.realizedPnlUsd)">{{ usd(portfolio.realizedPnlUsd) }}</dd></div>
            <div><dt>Return</dt><dd :class="signClass(totalReturn)">{{ pct(totalReturn, { signed: true, digits: 2 }) }}</dd></div>
          </dl>
        </div>
        <section data-reveal class="portfolio-allocation">
          <h2>Allocation</h2>
          <div v-if="cashShare != null" class="allocation-track" aria-hidden="true">
            <div v-series-reveal=".24" class="allocation-fill"><i :style="{ width: cashShare + '%' }" /></div>
          </div>
          <p v-else-if="partial">Awaiting prices for a full valuation.</p>
          <dl>
            <div><dt>Cash</dt><dd>{{ usd(portfolio.cashUsd) }}</dd></div>
            <div><dt>{{ partial ? 'Priced positions' : 'Open positions' }}</dt><dd>{{ usd(positionsValue) }}</dd></div>
          </dl>
        </section>
      </ArtworkCover>

      <section class="portfolio-section">
        <h2 data-reveal>Open positions <small>{{ portfolio.positions.length }}</small></h2>
        <p v-if="!portfolio.positions.length">No open positions. <NuxtLink to="/">Find a token</NuxtLink> to start a paper plan.</p>
        <table v-else>
          <thead><tr><th scope="col">Token</th><th scope="col">Avg price</th><th scope="col">Mark</th><th scope="col">Value</th><th scope="col">PnL</th></tr></thead>
          <tbody><tr v-for="position in portfolio.positions" :key="position.planId" data-reveal>
            <th scope="row"><NuxtLink :to="planLink(position.planId)">{{ position.symbol }} <span aria-hidden="true">↗</span></NuxtLink></th>
            <td data-label="Avg price">{{ price(position.avgPriceUsd) }}</td>
            <td data-label="Mark">{{ price(position.markPriceUsd) }}</td>
            <td data-label="Value">{{ usd(position.valueUsd) }}</td>
            <td class="position-pnl" data-label="PnL" :class="signClass(position.pnlPct)">{{ pct(position.pnlPct, { signed: true }) }}</td>
          </tr></tbody>
        </table>
      </section>

      <section class="portfolio-section portfolio-history">
        <h2 data-reveal>All plans <small>{{ portfolio.plans.length }}</small></h2>
        <p v-if="!portfolio.plans.length">No plans yet.</p>
        <ul v-else><li v-for="plan in portfolio.plans" :key="plan.id" data-reveal class="portfolio-plan">
          <NuxtLink :to="planLink(plan.id)">{{ plan.symbol }} <span aria-hidden="true">↗</span></NuxtLink>
          <span class="chip capitalize">{{ plan.status }}</span><span class="capitalize">{{ plan.mode }}</span>
          <span data-label="Size">{{ usd(plan.sizeUsd) }}</span><span data-label="PnL" :class="signClass(plan.pnlPct)">{{ pct(plan.pnlPct, { signed: true }) }}</span>
          <time :datetime="plan.createdAt">{{ ago(plan.createdAt) }}</time>
        </li></ul>
      </section>
      <Attribution compact />
    </div>
  </PageState>
</template>

<style src="~/assets/css/portfolio.css"></style>
