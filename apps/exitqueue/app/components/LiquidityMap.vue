<script setup lang="ts">
import type { LiquidityMap } from '@eq/shared'
import { computed } from 'vue'
import { short, usd, solscan } from '~/utils/format.ts'

/** Where the exit liquidity sits: one bar per pool, length = share of total reserve. */
const props = defineProps<{ map: LiquidityMap; demo?: boolean }>()
const rows = computed(() => props.map.pools.slice(0, 8))
const kindText = { cpmm: 'constant product', concentrated: 'concentrated (approx.)', curve: 'launch curve (approx.)' }
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between">
      <h3 class="font-semibold">Liquidity map</h3>
      <p class="num text-sm text-muted">{{ usd(map.totalReserveUsd, { compact: true }) }} total</p>
    </div>
    <p class="mt-1 text-xs text-faint">Compare the reserves across pools. The same sell can move the price further in a pool with less liquidity.</p>
    <ul class="mt-3 space-y-2.5">
      <li v-for="(p, index) in rows" :key="p.address" :title="`${p.name} · ${kindText[p.kind]} · fee ${p.feePct}%${p.modelled ? '' : ' · not used in the simulation'}`">
        <div class="flex items-baseline justify-between gap-2 text-sm">
          <component :is="demo ? 'span' : 'a'" :href="demo ? undefined : solscan('account', p.address)" target="_blank" rel="noopener" class="truncate hover:underline">
            <span class="font-medium">{{ p.dex }}</span>
            <span v-if="!demo" class="text-faint"> · {{ short(p.address) }}</span>
            <span v-if="p.approx" class="chip ml-1">approx.</span>
            <span v-if="!p.modelled" class="chip ml-1">not modelled</span>
          </component>
          <span class="num shrink-0">{{ usd(p.reserveUsd, { compact: true }) }} <span class="text-faint"><CountingValue :value="p.share * 100" :format="v => Math.round(v) + '%'" :duration=".55" :delay="index * .045" /></span></span>
        </div>
        <PercentageBar class="mt-1" :percentage="p.share * 100" :delay="index * .045" :fill-class="p.modelled ? 'bg-series-1' : 'bg-axis'" />
      </li>
    </ul>
    <p v-if="map.pools.length > rows.length" class="mt-2 text-xs text-faint">+ {{ map.pools.length - rows.length }} smaller pools</p>
  </div>
</template>
