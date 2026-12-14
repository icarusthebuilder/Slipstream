<script setup lang="ts">
import type { TrendingToken } from '@eq/shared'
import ExitScoreBadge from './ExitScoreBadge.vue'
import { pct, price, signClass, usd } from '~/utils/format.ts'

defineProps<{ pools: TrendingToken[]; demo: boolean }>()
</script>

<template>
  <div class="pool-list">
    <table class="w-full text-sm">
      <thead class="text-left text-xs text-faint">
        <tr>
          <th class="px-4 py-2 font-normal">Token</th>
          <th class="px-4 py-2 text-right font-normal">Price</th>
          <th class="px-4 py-2 text-right font-normal">24h</th>
          <th class="px-4 py-2 text-right font-normal">Liquidity</th>
          <th class="px-4 py-2 text-right font-normal" title="Average-price impact of a $1,000 buy in the trending pool, fees included">$1K buy impact</th>
          <th class="px-4 py-2 font-normal">Exit Score</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="t in pools" :key="t.pool" :data-pool="t.pool" class="cursor-pointer border-t border-rule" @click="navigateTo(`/t/${t.mint}${demo ? '?market=demo' : ''}`)">
          <td class="px-4 py-2.5">
            <NuxtLink :to="`/t/${t.mint}${demo ? '?market=demo' : ''}`" class="font-semibold hover:underline" @click.stop>{{ t.symbol }}</NuxtLink>
            <span class="ml-2 text-xs text-faint">{{ t.name }} · {{ t.dex }}</span>
          </td>
          <td class="num px-4 py-2.5 text-right">{{ price(t.priceUsd) }}</td>
          <td class="num px-4 py-2.5 text-right" :class="signClass(t.priceChange24hPct)">{{ pct(t.priceChange24hPct, { signed: true }) }}</td>
          <td class="num px-4 py-2.5 text-right">{{ usd(t.liquidityUsd, { compact: true }) }}</td>
          <td class="num px-4 py-2.5 text-right">{{ pct(t.buyImpact1kPct, { digits: 2 }) }}</td>
          <td class="px-4 py-2.5">
            <ExitScoreBadge v-if="t.exitScore !== null" :score="t.exitScore" />
            <span v-else class="text-xs text-faint">Open to score</span>
          </td>
        </tr>
      </tbody>
    </table>
    <details v-for="pool in pools" :key="pool.pool" class="mobile-pool">
      <summary><b>{{ pool.symbol }}</b><span>{{ price(pool.priceUsd) }}</span><small>{{ pool.name }} · {{ pool.dex }}</small><small :class="signClass(pool.priceChange24hPct)">{{ pct(pool.priceChange24hPct, { signed: true }) }} (24h)</small></summary>
      <div class="pool-disclosure">
      <dl><dt>Liquidity</dt><dd>{{ usd(pool.liquidityUsd, { compact: true }) }}</dd>
        <dt>$1K buy impact</dt><dd>{{ pct(pool.buyImpact1kPct, { digits: 2 }) }}</dd>
        <dt>Exit Score</dt><dd><ExitScoreBadge v-if="pool.exitScore !== null" :score="pool.exitScore" /><span v-else>Open to score</span></dd></dl>
      <NuxtLink :to="`/t/${pool.mint}${demo ? '?market=demo' : ''}`">Explore token ↗</NuxtLink>
      </div>
    </details>
  </div>
</template>
