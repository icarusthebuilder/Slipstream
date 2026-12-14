<script setup lang="ts">
import { scenarioNames } from '~/utils/scenarioNames.ts'
import { ref, watch } from 'vue'
import { usePageReveal } from '~/composables/usePageReveal.ts'
import type { Methodology } from '@eq/shared'
import { api } from '~/utils/client.ts'
import Attribution from '~/components/Attribution.vue'
import PageState from '~/components/PageState.vue'
import { useApi } from '~/composables/useApi.ts'

definePageMeta({ title: 'Methodology' })

const { data: model, loading, error } = useApi(() => api<Methodology>('/methodology'))
const endpoints = [
  ['/onchain/networks/solana/tokens/{mint}', 'Price, FDV, liquidity, volume, decimals'],
  ['/onchain/networks/solana/tokens/{mint}/info', 'Mint / freeze authority, developer holding, holder distribution'],
  ['/onchain/networks/solana/tokens/{mint}/pools', 'Every pool: reserve, DEX, price; the liquidity map'],
  ['/onchain/networks/solana/tokens/{mint}/top_holders?include_pnl_details=true', 'Sell pressure: balances, unrealized PnL, labels'],
  ['/onchain/networks/solana/tokens/{mint}/top_traders', 'Realized profit, early-buyer labels'],
  ['/onchain/networks/solana/pools/{pool}/trades', 'Who sold in the last hour; guard alerts; accuracy samples'],
  ['/onchain/networks/solana/pools/{pool}/ohlcv/minute', '24h price line'],
  ['/onchain/simple/networks/solana/token_price/{mints}', 'Paper fills and live plan prices (batched)'],
  ['/onchain/networks/solana/trending_pools', 'Home page list and accuracy sampling'],
]
const steps = [
  ['Entry', 'Route the buy across pools.'],
  ['Holder sales', 'Replay the first wave of selling.'],
  ['Stop fill', 'Sell into the liquidity left.'],
]
const hero = ref<HTMLElement | null>(null)
const guide = ref<HTMLElement | null>(null)
usePageReveal(hero)
usePageReveal(guide)
watch(guide, (element) => {
  if (!element) return
  if (window.location.hash === '#exit-score') element.querySelector('#exit-score')?.scrollIntoView()
}, { flush: 'post' })
</script>

<template>
  <div class="method">
    <div ref="hero">
      <ArtworkCover variant="magenta" class="method-cover">
        <div class="method-intro" data-reveal>
          <h1>How Slipstream models an exit</h1>
          <p>Follow a sell from entry to stop fill to see how pool depth and other holders affect your exit price.</p>
        </div>
        <ol class="method-flow" aria-label="Simulation sequence">
          <li v-for="[stage, detail] in steps" :key="stage" data-reveal>
            <strong>{{ stage }}</strong><span>{{ detail }}</span>
          </li>
        </ol>
      </ArtworkCover>
    </div>
    <PageState :loading="loading" :error="error" loading-text="Loading model parameters…">
      <div v-if="model" ref="guide" class="method-guide">
        <section data-reveal>
          <h2>First-wave sell pressure</h2>
          <p>Each scenario sets the share of a seller’s probability-weighted holding sold ahead of your stop. Bias shifts the sell probability.</p>
          <div class="method-scenarios">
            <article v-for="scenario in model.scenarios" :key="scenario.scenario" :class="'wave-' + scenario.scenario">
              <h3>{{ scenarioNames[scenario.scenario] }}</h3>
              <strong><CountingValue :value="scenario.firstWaveShare * 100" :format="v => Math.round(v) + '%'" /></strong>
              <PercentageBar :percentage="scenario.firstWaveShare * 100" fill-class="bg-[var(--wave)]" />
              <dl><dt>Sell bias</dt><dd>{{ scenario.bias > 0 ? '+' : '' }}{{ scenario.bias }}</dd></dl>
              <p>{{ scenario.description }}</p>
            </article>
          </div>
        </section>
        <section id="exit-score" data-reveal class="method-formula">
          <h2>Exit Score</h2>
          <p class="num">{{ model.exitScoreFormula }}</p>
        </section>
        <div class="method-spread">
          <section data-reveal>
            <h2>Pool depth</h2>
            <p>Each pool follows x · y = k, with half its reported reserve on each side. Concentrated pools use {{ (model.depthFactorConcentrated * 100).toFixed(0) }}% of reported reserves as usable depth and are marked approximate.</p>
            <p>Orders route in small chunks to the best available price. The model skips dust pools and pools priced more than 15% away from the main pool. The default fee is {{ model.defaultFeePct }}%.</p>
          </section>
          <section data-reveal>
            <h2>Who sells first?</h2>
            <p>Sell probability is q = sigmoid(z), where z combines the weights below. Holders with q ≥ 0.5 sell before your stop. Pool and program accounts are excluded.</p>
            <details><summary>Model weights · {{ model.weightsVersion }}</summary>
              <table><caption class="sr-only">Sell probability weights</caption><tbody>
                <tr v-for="(weight, factor) in model.weights" :key="factor"><th scope="row">{{ factor }}</th><td>{{ weight }}</td></tr>
              </tbody></table>
            </details>
          </section>
          <section data-reveal>
            <h2>The replay</h2>
            <p>Slipstream routes your entry, simulates holder sales, then sells your position at the stop trigger into the remaining liquidity. A binary search finds the largest position whose estimated loss fits your target.</p>
          </section>
          <section data-reveal>
            <h2>Plans and the guard</h2>
            <p>The model searches for a stop trigger that meets your loss target. Each take-profit tranche moves the price by at most {{ model.trancheMaxImpactPct }}% in the simulation.</p>
            <p>The guard checks pool trades every 30 seconds. A sale by the developer or a top holder over 100% in profit raises an alert and tightens paper stops.</p>
          </section>
          <section data-reveal>
            <h2>Model reference</h2>
            <details><summary>Assumptions</summary><ul><li v-for="assumption in model.assumptions" :key="assumption">{{ assumption }}</li></ul></details>
            <details><summary>Data sources</summary>
              <dl class="method-sources"><div v-for="[path, purpose] in endpoints" :key="path"><dt>{{ path }}</dt><dd>{{ purpose }}</dd></div></dl>
              <p>Live swaps and cross-check quotes use Jupiter Swap v2 via /swap/v2/order and /swap/v2/execute.</p>
              <Attribution compact />
            </details>
          </section>
        </div>
      </div>
    </PageState>
  </div>
</template>

<style src="~/assets/css/methodology.css"></style>
