<script setup lang="ts">
import type { Plan } from '@eq/shared'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, ApiRequestError } from '~/utils/client.ts'
import EventTimeline, { type TimelineItem } from '~/components/EventTimeline.vue'
import OrdersTable from '~/components/OrdersTable.vue'
import PageState from '~/components/PageState.vue'
import PlanPriceLevels from '~/components/PlanPriceLevels.vue'
import { pct, price, usd } from '~/utils/format.ts'
import { useApi } from '~/composables/useApi.ts'
import { useSse } from '~/composables/useSse.ts'

definePageMeta({ title: 'Plan', walletOnly: true })

const route = useRoute()
const id = String(route.params.id)
const snapshot = import.meta.dev && route.query.market === 'demo' && id.startsWith('demo-')
  ? (await import('~/utils/demoTokenDetail.ts')).createDemoTokenDetail(id.slice(5)) : null
const preview = import.meta.dev && snapshot ? (await import('~/utils/demoPlan.ts')).previewActivePlan(snapshot, useState<Plan | undefined>(`demo-plan:${snapshot.header.mint}`).value) : null
const plan = useApi(async () => preview ?? api<Plan>(`/plans/${id}`))
const monitor = ref<HTMLElement | null>(null)
usePageReveal(monitor)
const signedPercent = (value: number) => pct(value, { signed: true })
const p = computed(() => plan.data.value)
const submittingSwap = computed(() => p.value?.orders.find(order => order.status === 'submitting'))
let refreshing: Promise<void> | undefined
function refreshPlan(): Promise<void> {
  return refreshing ??= plan.reload().finally(() => { refreshing = undefined })
}
const livePrice = ref<number | null>(null)
const live = ref<TimelineItem[]>([])
const busy = ref('')
const error = ref('')
const newStop = ref<number | null>(null)

const mark = computed(() => livePrice.value ?? p.value?.lastPriceUsd ?? null)
const pnl = computed(() => (p.value?.entryPriceUsd && mark.value ? (mark.value / p.value.entryPriceUsd - 1) * 100 : p.value?.pnlPct ?? null))
const statusText = { draft: 'Draft', active: 'Active', closed: 'Closed', cancelled: 'Cancelled' }

const timeline = computed<TimelineItem[]>(() => {
  const fromDb: TimelineItem[] = (p.value?.events ?? []).map((e) => ({
    id: e.id,
    at: e.at,
    title: `${e.label ?? 'A top holder'} sold ${usd(e.soldUsd)}${e.unrealizedPnlPct !== null ? ` (was ${pct(e.unrealizedPnlPct, { signed: true })} in profit)` : ''}`,
    detail: e.action,
    wallet: e.wallet,
    tx: e.tx,
    alert: true,
  }))
  const fills: TimelineItem[] = (p.value?.orders ?? [])
    .filter((o) => o.status === 'filled' && o.filledAt)
    .map((o) => ({ id: o.id, at: o.filledAt!, title: `${o.kind === 'entry' ? 'Bought' : o.kind === 'tp' ? 'Took profit' : o.kind === 'sl' ? 'Stop filled' : 'Exited'} at ${price(o.filledPriceUsd)}`, detail: o.note ?? undefined, tx: o.tx }))
  // A live insider alert is also stored (same trade tx): once reloaded, show the stored one only.
  const storedTx = new Set(fromDb.map((e) => e.tx).filter(Boolean))
  return [...live.value.filter((e) => !e.tx || !storedTx.has(e.tx)), ...fromDb, ...fills].sort((a, b) => b.at.localeCompare(a.at))
})

let n = 0
if (!preview) useSse(`/api/v1/plans/${id}/events`, {
  'price.tick': (d) => (livePrice.value = d.priceUsd),
  'guard.alert': (d) => {
    live.value.unshift({
      id: `live-${n++}`,
      at: new Date().toISOString(),
      title: d.soldUsd ? `${d.label ?? 'A top holder'} sold ${usd(d.soldUsd)}` : d.kind === 'stop' ? `Stop price reached at ${price(d.priceUsd)}` : `Take-profit reached at ${price(d.priceUsd)}`,
      detail: d.action,
      wallet: d.wallet ?? null,
      tx: d.tx ?? null,
      alert: true,
    })
    if (live.value.length > 50) live.value.length = 50
    void plan.reload()
  },
  'order.filled': () => void plan.reload(),
  'plan.updated': () => void refreshPlan(),
})

const message = (err: unknown) => (err instanceof ApiRequestError ? err.message : err instanceof Error ? err.message : String(err))

async function exitNow() {
  if (preview || busy.value || p.value?.mode !== 'paper') return
  busy.value = 'exit'
  error.value = ''
  try {
    await api(`/plans/${id}/exit`, { method: 'POST', timeoutMs: 60_000 })
    await plan.reload()
  } catch (err) {
    error.value = message(err)
  } finally {
    busy.value = ''
  }
}

async function tighten() {
  if (preview || busy.value || !newStop.value) return
  busy.value = 'tighten'
  error.value = ''
  try {
    plan.data.value = await api<Plan>(`/plans/${id}/tighten`, { method: 'POST', body: { stopPriceUsd: newStop.value } })
    newStop.value = null
  } catch (err) {
    error.value = message(err)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <PageState :loading="plan.loading.value && !p" :error="plan.error.value">
    <div v-if="p" ref="monitor" class="plan-monitor">
      <ArtworkCover class="monitor-cover" data-reveal>
        <div>
          <NuxtLink :to="{path: `/t/${p.mint}`, query: preview ? { market: 'demo' } : {}}" class="text-sm underline">Back to {{ p.symbol }} analysis</NuxtLink>
          <h1>{{ p.symbol }} exit plan</h1>
          <div class="flex flex-wrap gap-2">
            <span class="chip">{{ p.mode === 'paper' ? 'Paper' : 'Live' }}</span>
            <span class="chip">{{ statusText[p.status] }}</span><DemoDataLabel v-if="preview" />
          </div>
        </div>
        <PriceQuote class="monitor-quote" :value="mark">
          <p>PnL <b><CountingValue :value="pnl" :format="signedPercent" /></b></p>
          <div class="quote-foot"><span>Position <b>{{ usd(p.sizeUsd) }}</b></span><span>Entry <b>{{ price(p.entryPriceUsd) }}</b></span></div>
        </PriceQuote>
      </ArtworkCover>
      <PlanPriceLevels :plan="p" :mark="mark" />
      <p v-if="error" class="mt-3 rounded-lg border border-critical p-3 text-sm" role="alert">{{ error }}</p>
      <div class="mt-4 grid gap-4 lg:grid-cols-5">
        <section class="card min-w-0 lg:col-span-3" data-reveal>
          <h2 class="font-semibold">Orders</h2>
          <div class="mt-2"><OrdersTable :orders="p.orders" /></div>
          <p v-if="p.mode === 'live'" class="mt-3 text-xs text-faint">Slipstream monitors your stop and take-profit levels. When a level triggers, an alert appears here. Sign the exit swap in your wallet to sell.</p>
          <form v-if="!preview && p.status === 'active'" class="mt-4 flex flex-wrap items-end gap-2" @submit.prevent="tighten">
            <label class="block">
              <span class="text-xs text-muted">Move the stop up to (USD price)</span>
              <input v-model.number="newStop" type="number" step="any" min="0" class="input num mt-1 w-48" :placeholder="p.slTriggerPriceUsd ? String(p.slTriggerPriceUsd.toPrecision(4)) : ''" />
            </label>
            <button class="btn btn-primary" type="submit" :disabled="!newStop || busy !== ''">Tighten stop</button>
          </form>
          <LiveSwapAction v-if="!preview && p.mode === 'live' && (p.status === 'active' || submittingSwap)" :key="p.status" :action="p.status === 'draft' ? 'activate' : 'exit'" :plan-id="id" :pending-signature="submittingSwap?.tx"
            :symbol="p.symbol" :label="p.status === 'draft' ? 'Get entry quote' : 'Get exit quote'" :disabled="busy !== ''" @busy="busy = $event ? 'exit' : ''" @filled="refreshPlan()" />
          <button v-else-if="!preview && p.status === 'active'" class="btn btn-danger mt-4" :disabled="busy !== ''" @click="exitNow">
            {{ busy === 'exit' ? 'Selling…' : 'Exit now' }}
          </button>
        </section>
        <section class="card monitor-guard min-w-0 lg:col-span-2" data-reveal>
          <h2 class="font-semibold">Guard</h2>
          <p class="mt-1 text-sm">
            Watches this token's pools for sells by top holders in profit. On an alert, paper stops tighten to 10% below the price automatically.
          </p>
          <div class="guard-timeline mt-3"><EventTimeline :items="timeline" /></div>
        </section>
      </div>
    </div>
  </PageState>
</template>

<style scoped src="~/assets/css/plan-monitor.css"></style>
