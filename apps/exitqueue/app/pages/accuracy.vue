<script setup lang="ts">
import type { AccuracyReport } from '@eq/shared'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '~/utils/client.ts'
import { ago } from '~/utils/format.ts'
import { createDemoAccuracy } from '~/utils/demoAccuracy.ts'
import { useApi } from '~/composables/useApi.ts'
import { usePageReveal } from '~/composables/usePageReveal.ts'

definePageMeta({ title: 'Model accuracy' })
const route = useRoute()
const demo = computed(() => import.meta.dev && route.query.market === 'demo')
const { data: report, loading, error } = useApi(async () =>
  demo.value ? createDemoAccuracy() : api<AccuracyReport>('/accuracy'))
const page = ref<HTMLElement | null>(null)
const maxError = computed(() => Math.max(0, ...report.value?.byDex.map(d => d.meanAbsErrPct) ?? []))
const pointsLabel = (value: number) => value.toFixed(2)
usePageReveal(page)
</script>

<template>
  <div class="accuracy">
    <ArtworkCover variant="magenta" class="accuracy-cover">
      <div class="accuracy-intro">
        <DemoDataLabel v-if="demo" />
        <h1>Model accuracy</h1>
        <p>How closely does Slipstream predict the price move after a sell? Each hour, we sample sells of $300 or more in trending Solana pools.</p>
      </div>
      <section v-if="!loading && !error && report?.samples" class="accuracy-summary">
        <h2>Mean absolute error</h2>
        <strong><CountingValue :value="report.meanAbsErrPct" :format="pointsLabel" empty="—" /></strong>
        <span>percentage points of impact</span>
        <dl>
          <div><dt>Median error</dt><dd>{{ report.medianAbsErrPct == null ? '—' : pointsLabel(report.medianAbsErrPct) + ' pts' }}</dd></div>
          <div><dt>Samples</dt><dd><CountingValue :value="report.samples" :format="v => Math.round(v).toLocaleString('en-US')" /></dd></div>
          <div><dt>Updated</dt><dd>{{ ago(report.updatedAt) }}</dd></div>
        </dl>
      </section>
    </ArtworkCover>
    <PageState :loading="loading" :error="error" :empty="!report?.samples" empty-text="No trades sampled yet. Slipstream checks for eligible sells every hour.">
      <div v-if="report" ref="page" class="accuracy-columns">
        <AccuracyPlot data-reveal :points="report.points" :samples="report.samples" />
        <section data-reveal class="accuracy-panel accuracy-venues">
          <h2>Error by DEX</h2>
          <p>Average distance between predicted and observed impact, in percentage points.</p>
          <table>
            <thead><tr><th scope="col">DEX</th><th scope="col">Samples</th><th scope="col">Mean error</th></tr></thead>
            <tbody><tr v-for="(venue, index) in report.byDex" :key="venue.dex">
              <th scope="row">{{ venue.dex }}</th><td>{{ venue.samples }}</td>
              <td>{{ pointsLabel(venue.meanAbsErrPct) }} pts<PercentageBar class="mt-1" fill-class="accuracy-error-fill" :delay="index * .08" :percentage="maxError ? venue.meanAbsErrPct / maxError * 100 : 0" /></td>
            </tr></tbody>
          </table>
          <p>Slipstream models concentrated-liquidity pools with 60% usable depth. This approximation can increase error for DLMM, CLMM, and Orca pools.</p>
          <NuxtLink to="/methodology">Read the methodology ↗</NuxtLink>
        </section>
      </div>
    </PageState>
    <Attribution compact />
  </div>
</template>

<style src="~/assets/css/accuracy.css"></style>
