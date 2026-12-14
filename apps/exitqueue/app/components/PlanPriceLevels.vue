<script setup lang="ts">
import { gsap } from 'gsap'
import type { Plan } from '@eq/shared'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { price } from '~/utils/format.ts'
import { playWhenVisible } from '~/utils/visibleTween.ts'

const props = defineProps<{ plan: Plan; mark: number | null }>()
const chart = ref<HTMLElement | null>(null)
const levels = computed(() => {
  const targets = [...new Set(props.plan.orders.filter(order => order.kind === 'tp' && order.status !== 'cancelled')
    .map(order => order.triggerPriceUsd).filter((value): value is number => value != null))].sort((a, b) => a - b)
  const points = [
    { label: 'Stop', kind: 'stop', value: props.plan.slTriggerPriceUsd },
    { label: 'Entry', kind: 'entry', value: props.plan.entryPriceUsd },
    { label: 'Current', kind: 'current', value: props.mark },
    ...targets.map((value, index) => ({ label: `Target ${index + 1}`, kind: 'target', value })),
  ].flatMap(point => point.value != null && Number.isFinite(point.value) ? [{ ...point, value: point.value }] : [])
  const prices = points.map(point => point.value)
  const low = Math.min(...prices)
  const span = Math.max(...prices) - low
  return points.map(point => ({ ...point, position: span ? 4 + 92 * (point.value - low) / span : 50 }))
})
const nextTarget = computed(() => {
  const pending = props.plan.orders.filter(order => order.kind === 'tp' && ['planned', 'pending'].includes(order.status))
  const prices = pending.flatMap(order => order.triggerPriceUsd == null ? [] : [order.triggerPriceUsd])
  return props.plan.status === 'active' && prices.length ? Math.min(...prices) : null
})
let dispose: (() => void) | undefined
onMounted(() => {
  if (!chart.value) return
  const el = chart.value
  dispose = playWhenVisible(el, () => {
    const vertical = matchMedia('(max-width: 600px)').matches
    return gsap.timeline().from(el.querySelector('.spine'), {
      [vertical ? 'scaleY' : 'scaleX']: 0, transformOrigin: vertical ? 'bottom' : 'left', duration: .55,
    }).from(el.querySelectorAll('.point'), { opacity: 0, duration: .28, stagger: .045 })
  })
})
onBeforeUnmount(() => dispose?.())
</script>

<template>
  <section class="levels card" data-reveal>
    <header><h2>Price levels</h2><p v-if="nextTarget != null">Next take-profit <strong>{{ price(nextTarget) }}</strong></p></header>
    <div v-if="levels.length" class="plot">
      <div ref="chart" class="axis" aria-hidden="true"><div class="spine"></div>
        <span v-for="level in levels" :key="level.label" class="point" :class="level.kind" :style="{ '--position': level.position + '%' }"></span>
      </div>
      <dl><div v-for="level in levels" :key="level.label"><dt><i :class="level.kind"></i>{{ level.label }}</dt><dd>{{ price(level.value) }}</dd></div></dl>
    </div>
    <p v-else class="text-muted">Price levels will appear when pricing is available.</p>
  </section>
</template>

<style scoped>
.levels { padding: clamp(1.25rem, 3vw, 2.3rem); margin-top: 1rem; border-radius: 24px; background: var(--market-magenta); }
header, dl { display: flex; align-items: baseline; gap: .8rem 2rem; flex-wrap: wrap; }
header { justify-content: space-between; }
h2 { font-size: 1.5rem; letter-spacing: -.045em; font-weight: 600; }
header p, dt { font-size: .85rem; color: white; }
header strong { color: white; margin-left: .35rem; }
.axis { position: relative; height: 46px; margin: 1rem 0; background: repeating-linear-gradient(90deg,transparent 0 calc(5% - 1px),#ffffff18 calc(5% - 1px) 5%) center / 100% 10px no-repeat; }
.spine { position: absolute; inset: 50% 0 auto; height: 2px; background: linear-gradient(90deg,#e5b788,#bba6fc,#9dcdbc); }
.point, dt i { width: 10px; height: 10px; display: inline-block; background: #a8d6be; border-radius: 50%; }
.point { position: absolute; left: var(--position); top: 50%; translate: -50% -50%; transition: left .4s, top .4s; }
.stop { border-radius: 1px; background: #efbc88; }
.entry { background: #e0dbe7; border-radius: 0; width: 3px; height: 14px; }
.current { rotate: 45deg; background: #c8acff; border-radius: 2px; outline: 2px solid #302b38; z-index: 1; }
dt { display: flex; align-items: center; gap: .55rem; }
dd { font-variant-numeric: tabular-nums; font-weight: 600; }
@media (max-width: 600px) {
  .plot { display: grid; grid-template-columns: 30px 1fr; gap: 1rem; margin-top: 1.2rem; }
  .axis { height: auto; margin: 0; background: none; }
  .spine { inset: 0 auto 0 50%; width: 2px; height: auto; background: linear-gradient(0deg,#e5b788,#bba6fc,#9dcdbc); }
  .point { top: calc(100% - var(--position)); left: 50%; }
  dl { display: grid; gap: .55rem; }
  dl > div { display: flex; justify-content: space-between; gap: .75rem; }
}
@media (prefers-reduced-motion: reduce) { .point { transition: none; } }
</style>
