<script setup lang="ts">
import { PLAN_MIN_SIZE_USD, type Plan, type PlanDraft, type PlanMode, type TokenHeader, type TpLevel } from '@eq/shared'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, ApiRequestError } from '~/utils/client.ts'
import Attribution from '~/components/Attribution.vue'
import ExitScoreBadge from '~/components/ExitScoreBadge.vue'
import LiveWarning from '~/components/LiveWarning.vue'
import OrdersTable from '~/components/OrdersTable.vue'
import PageState from '~/components/PageState.vue'
import { loss, price, usd } from '~/utils/format.ts'
import { useApi } from '~/composables/useApi.ts'
import { useSession } from '~/composables/useSession.ts'
import { signAndSubmit, type ActionResult } from '~/utils/swap.ts'

definePageMeta({ title: 'Build an exit plan', walletOnly: true })

const route = useRoute()
const router = useRouter()
const session = useSession()
const mint = computed(() => String(route.params.mint))
const snapshot = import.meta.dev && route.query.market === 'demo'
  ? (await import('~/utils/demoTokenDetail.ts')).createDemoTokenDetail(mint.value) : null
const preview = import.meta.dev && snapshot ? (await import('~/utils/demoPlan.ts')).buildDemoPlan : null
const header = useApi(async () => snapshot?.header ?? api<TokenHeader>(`/tokens/${mint.value}`, { timeoutMs: 45_000 }))
const builder = ref<HTMLElement | null>(null)
const result = ref<HTMLElement | null>(null)
usePageReveal(builder)
usePageReveal(result)
const cfg = computed(() => session.config.value)

const sizeUsd = ref(250)
const maxLossPct = ref(30)
const tp = ref<TpLevel[]>([
  { multiple: 2, sellPct: 50 },
  { multiple: 4, sellPct: 30 },
])
const mode = ref<PlanMode>('paper')
const liveConfirmed = ref(false)

const draft = ref<PlanDraft | null>(null)
const busy = ref<'' | 'draft' | 'activate'>('')
const error = ref('')
const liveAllowed = computed(() => !snapshot && cfg.value?.liveTradingEnabled === true)
const tpTotal = computed(() => tp.value.reduce((total, level) => total + Number(level.sellPct), 0))
const validLevels = computed(() => tp.value.every(level => level.multiple >= 1.05 && level.multiple <= 100 && level.sellPct >= 1 && level.sellPct <= 100))
const request = computed(() => ({ mint: mint.value, sizeUsd: sizeUsd.value, maxLossPct: maxLossPct.value,
  mode: mode.value, tp: tp.value.map(level => ({ ...level })) }))
const demoPlan = snapshot ? useState<Plan | undefined>(`demo-plan:${mint.value}`) : null
const calculatedInputs = ref('')
const stale = computed(() => calculatedInputs.value !== JSON.stringify(request.value))
if (snapshot && preview) {
  draft.value = preview(snapshot, request.value)
  if (demoPlan) demoPlan.value = draft.value.plan
  calculatedInputs.value = JSON.stringify(request.value)
}
const minSize = computed(() => PLAN_MIN_SIZE_USD[mode.value])
const maxSize = computed(() => (mode.value === 'live' ? (cfg.value?.liveMaxSizeUsd ?? 0) : 50_000))
const sizeOk = computed(() => sizeUsd.value >= minSize.value && sizeUsd.value <= maxSize.value)
const sizeHint = computed(() => {
  if (sizeOk.value) return ''
  const range = `${usd(minSize.value)}–${usd(maxSize.value)}`
  return mode.value === 'live' ? `Live plans: ${range} on this server.` : `Paper plans: ${range}.`
})
const canDraft = computed(() => sizeOk.value && validLevels.value && tpTotal.value <= 100 && (mode.value === 'paper' || (liveConfirmed.value && liveAllowed.value)))

// Keep the size valid when the mode changes: the paper default ($250) is far above the live cap.
watch(mode, () => {
  liveConfirmed.value = false
  sizeUsd.value = Math.min(Math.max(sizeUsd.value, minSize.value), maxSize.value)
  draft.value = null
})

function addLevel() {
  const lastMultiple = tp.value.at(-1)?.multiple ?? 1.5
  tp.value.push({ multiple: Math.round(lastMultiple * 2 * 10) / 10, sellPct: Math.max(1, Math.min(25, 100 - tpTotal.value)) })
}

const message = (err: unknown) => (err instanceof ApiRequestError ? err.message : err instanceof Error ? err.message : String(err))

async function makeDraft() {
  if (!canDraft.value || busy.value) return
  const inputs = request.value
  busy.value = 'draft'
  error.value = ''
  try {
    draft.value = snapshot && preview ? preview(snapshot, inputs) : await api<PlanDraft>('/plans', {
      method: 'POST',
      body: inputs,
      timeoutMs: 60_000,
    })
    if (demoPlan) demoPlan.value = draft.value.plan
    calculatedInputs.value = JSON.stringify(inputs)
  } catch (err) {
    error.value = message(err)
  } finally {
    busy.value = ''
  }
}

async function activate() {
  if (!draft.value || stale.value || busy.value || !canDraft.value || snapshot) return
  busy.value = 'activate'
  error.value = ''
  const id = draft.value.plan.id
  try {
    const res = await api<ActionResult>(`/plans/${id}/activate`, { method: 'POST', timeoutMs: 60_000 })
    if (res.toSign) {
      const out = await signAndSubmit(id, res.toSign)
      if (out.status !== 'Success') throw new Error(out.error ?? 'The swap failed. Nothing was bought.')
    }
    await router.push(`/plans/${id}`)
  } catch (err) {
    error.value = message(err)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <PageState :loading="header.loading.value" :error="header.error.value">
    <div v-if="header.data.value" class="plan-builder">
      <div ref="builder">
        <ArtworkCover class="plan-cover" data-reveal>
          <div>
            <NuxtLink :to="{ path: `/t/${mint}`, query: snapshot ? { market: 'demo' } : {} }" class="plan-back">← {{ header.data.value.symbol }} exit analysis</NuxtLink>
            <h1>Exit plan</h1>
          </div>
          <PriceQuote class="plan-quote" :value="header.data.value.priceUsd">
            <template #label>{{ header.data.value.symbol }} · <DemoDataLabel v-if="snapshot" /><template v-else>CoinGecko</template></template>
          </PriceQuote>
        </ArtworkCover>

        <div class="plan-grid">
          <section class="card plan-editor space-y-5" data-reveal>
            <h2>Position setup</h2>
            <fieldset class="plan-mode">
              <legend>Trading mode</legend>
              <label>
                <input v-model="mode" type="radio" value="paper" name="plan-mode" />
                <span><b>Paper</b><small>${{ (cfg?.paperStartingCashUsd ?? 10000).toLocaleString('en-US') }} simulated account</small></span>
              </label>
              <label>
                <input v-model="mode" type="radio" value="live" name="plan-mode" :disabled="!liveAllowed" />
                <span><b>Live</b><small>{{ liveAllowed ? 'Jupiter · your wallet' : snapshot ? 'Preview only' : 'Off on this server' }}</small></span>
              </label>
            </fieldset>
            <LiveWarning v-if="mode === 'live'" v-model="liveConfirmed" :max-size-usd="cfg?.liveMaxSizeUsd ?? 25" />

            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="text-sm text-muted">Position size (USD)</span>
                <input v-model.number="sizeUsd" type="number" :min="minSize" :max="maxSize" :step="mode === 'live' ? 0.5 : 10" class="input num mt-1" />
                <span v-if="sizeHint" class="mt-1 block text-xs text-critical-ink" role="alert">{{ sizeHint }}</span>
              </label>
              <label class="block">
                <span class="flex justify-between text-sm text-muted">Target loss limit <span class="num text-ink">−{{ maxLossPct }}%</span></span>
                <input v-model.number="maxLossPct" type="range" min="5" max="90" class="mt-3 w-full accent-[var(--color-accent)]" />
              </label>
            </div>

            <div class="ladder">
              <div class="ladder-heading">
                <h3>Take-profit ladder</h3>
                <button :disabled="tp.length >= 4" @click="addLevel">+ Add level</button>
              </div>
              <div v-if="tp.length" class="ladder-row ladder-labels" aria-hidden="true">
                <span>Level</span><span>Entry ×</span><span>Sell %</span>
              </div>
              <div v-for="(level, i) in tp" :key="i" class="ladder-row">
                <span>TP {{ i + 1 }}</span>
                <input v-model.number="level.multiple" type="number" min="1.05" max="100" step="any" class="input num" :aria-label="`TP ${i + 1} price multiple`" />
                <input v-model.number="level.sellPct" type="number" min="1" max="100" class="input num" :aria-label="`TP ${i + 1} percent to sell`" />
                <button :aria-label="`Remove TP ${i + 1}`" @click="tp.splice(i, 1)">×</button>
              </div>
              <p v-if="tpTotal > 100" role="alert" class="mt-2 text-sm text-critical-ink">The levels sell {{ tpTotal }}% in total; keep it at 100% or less.</p>
              <p v-if="!validLevels" role="alert" class="text-sm text-critical-ink">Use a price multiple from 1.05 to 100 and a sale from 1% to 100% per level.</p>
            </div>

          </section>
          <aside class="card plan-summary" data-reveal>
            <h2>Position summary</h2>
            <p class="text-muted">Position size</p>
            <strong class="plan-amount"><CountingValue :value="sizeOk ? sizeUsd : null" :format="usd" /></strong>
            <div class="summary-line"><span>Target loss limit</span><b>{{ sizeOk ? usd(sizeUsd * maxLossPct / 100) : '—' }}</b></div>
            <h3>Take-profit allocation</h3>
            <div v-for="(level, index) in tp" :key="index" class="allocation">
              <div><span>TP {{ index + 1 }} · {{ level.multiple }}× entry</span><b>{{ level.sellPct }}%</b></div>
              <PercentageBar class="mt-1" :percentage="level.sellPct" fill-class="bg-white" />
            </div>
            <div class="summary-line"><span>Unallocated</span><b>{{ Math.max(0, 100 - tpTotal) }}%</b></div>
          </aside>
            <button class="btn btn-primary plan-calculate" :disabled="!canDraft || busy !== ''" @click="makeDraft">
              {{ busy === 'draft' ? 'Solving the stop…' : draft ? 'Recalculate plan' : 'Calculate plan' }}
            </button>
        </div>
      </div>

      <p v-if="error" class="mt-4 rounded-lg border border-critical p-3 text-sm" role="alert">{{ error }}</p>

      <div v-if="draft" ref="result"><section class="card plan-results mt-5" data-reveal>
        <div class="plan-risk">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>{{ snapshot ? 'Paper plan preview' : 'Your plan' }}</h2>
              <p v-if="stale" role="status" class="text-sm text-warning-ink">Inputs changed. Recalculate to update these orders.</p>
              <p class="mt-1 text-sm text-muted">{{ usd(draft.plan.sizeUsd) }} of {{ draft.plan.symbol }}, {{ draft.plan.mode }} mode</p>
            </div>
            <ExitScoreBadge :score="draft.plan.sim?.exitScore" />
          </div>
          <div class="plan-risk-metrics mt-4 grid gap-3 sm:grid-cols-3">
            <SimulationMetric label="Stop trigger" :value="draft.slTriggerPct" :format="loss" series="stop">at {{ price(draft.plan.slTriggerPriceUsd) }}</SimulationMetric>
            <SimulationMetric label="Estimated loss at exit" :value="draft.plan.sim?.realistic.lossPct" :format="loss" series="exit">your limit −{{ draft.plan.maxLossPct }}%</SimulationMetric>
            <SimulationMetric label="Size within loss target" :value="draft.plan.sim?.maxSafeSizeUsd" :format="usd" empty="None" />
          </div>
        </div>
        <p class="mt-3 text-sm" :class="draft.slNote.startsWith('No stop') ? 'rounded-lg border border-warning p-3' : 'text-muted'">{{ draft.slNote }}</p>
        <div class="mt-4"><OrdersTable :orders="draft.plan.orders" /></div>
        <p class="mt-2 text-xs text-faint">Slipstream splits take-profits into smaller sales targeting at most 2% modelled price impact per sale.</p>
        <button v-if="!snapshot" class="btn btn-primary mt-4 w-full" :disabled="busy !== '' || stale || !canDraft" @click="activate">
          {{
            busy === 'activate'
              ? draft.plan.mode === 'live'
                ? 'Approve the swap in your wallet…'
                : 'Buying on paper…'
              : draft.plan.mode === 'live'
                ? `Buy ${usd(draft.plan.sizeUsd)} with your wallet`
                : `Start paper trade (${usd(draft.plan.sizeUsd)})`
          }}
        </button>
        <NuxtLink v-if="snapshot" :to="{ path: `/plans/demo-${snapshot.header.mint}`, query: { market: 'demo' } }" class="btn btn-primary mt-4">Preview active plan</NuxtLink>
        <Attribution v-if="!snapshot" compact />
      </section></div>
    </div>
  </PageState>
</template>

<style scoped src="~/assets/css/plan-builder.css"></style>
