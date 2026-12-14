<script setup lang="ts">
import type { AccuracyPoint } from '@eq/shared'
import { gsap } from 'gsap'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { pct, usd } from '~/utils/format.ts'
import { playWhenVisible } from '~/utils/visibleTween.ts'

const props = defineProps<{ points: AccuracyPoint[]; samples: number }>()
const selected = ref(0)
const trade = computed(() => props.points[selected.value])
const plot = ref<SVGSVGElement | null>(null)
const step = computed(() => {
  const peak = Math.max(.01, ...props.points.flatMap(p => [Math.abs(p.predictedPct), Math.abs(p.actualPct)]))
  const magnitude = 10 ** Math.floor(Math.log10(peak / 4))
  return ([1, 2, 2.5, 5, 10].find(n => n * magnitude * 4 >= peak) ?? 10) * magnitude
})
const offset = (impact: number) => Math.abs(impact) / (step.value * 4) * 240
let stop: (() => void) | undefined
onMounted(() => {
  const svg = plot.value
  if (!svg) return
  stop = playWhenVisible(svg, () => gsap.timeline()
    .from(svg.querySelector('.prediction-line'), { strokeDashoffset: 1, autoRound: false, duration: .65 })
    .from(svg.querySelectorAll('.sample'), { opacity: 0, duration: .24, stagger: { amount: .48 } }, .65))
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section class="accuracy-panel">
    <h2>Predicted vs actual impact</h2>
    <p>Each dot is one sell. Above the diagonal, the observed price move was larger than the predicted move.</p>
    <template v-if="points.length">
      <svg ref="plot" class="accuracy-plot" viewBox="0 0 310 302" role="img" aria-label="Predicted and observed price impact magnitudes">
        <g v-for="n in 5" :key="n" class="plot-grid">
          <line :x1="50 + (n-1)*60" :x2="50 + (n-1)*60" y1="16" y2="256" />
          <line x1="50" x2="290" :y1="256 - (n-1)*60" :y2="256 - (n-1)*60" />
          <text :x="50 + (n-1)*60" y="274">{{ Number(((n-1)*step).toPrecision(4)) }}%</text>
          <text x="44" :y="259 - (n-1)*60" text-anchor="end">{{ Number(((n-1)*step).toPrecision(4)) }}%</text>
        </g>
        <text x="170" y="296">Predicted impact</text>
        <text transform="translate(10 136) rotate(-90)">Actual impact</text>
        <path d="M50 256 L290 16" pathLength="1" stroke-dasharray="1 1" class="prediction-line" />
        <g v-for="(point, index) in points" :key="index" class="sample"
          :transform="`translate(${50 + offset(point.predictedPct)} ${256 - offset(point.actualPct)})`"
          @pointerenter="selected = index" @click="selected = index">
          <circle r="7" fill="transparent" />
          <circle r="3" class="trade-dot" opacity=".85" />
        </g>
        <circle v-if="trade" :cx="50 + offset(trade.predictedPct)" :cy="256 - offset(trade.actualPct)"
          r="5" class="selected-ring" fill="none" pointer-events="none" />
      </svg>
      <div class="sample-details">
        <label>Sample {{ selected + 1 }} of {{ points.length }}
          <input v-model.number="selected" aria-label="Inspect sample" type="range" min="0" :max="points.length - 1" />
        </label>
        <dl v-if="trade" aria-live="polite">
          <div><dt>{{ trade.dex }} sell</dt><dd>{{ usd(trade.sizeUsd) }}</dd></div>
          <div><dt>Predicted</dt><dd>{{ pct(trade.predictedPct, { digits: 2 }) }}</dd></div>
          <div><dt>Actual</dt><dd>{{ pct(trade.actualPct, { digits: 2 }) }}</dd></div>
        </dl>
      </div>
    </template>
    <p v-else>No individual trades available.</p>
    <small v-if="samples > points.length">Showing {{ points.length }} of {{ samples }} sampled sells.</small>
  </section>
</template>
