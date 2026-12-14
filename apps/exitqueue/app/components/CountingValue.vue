<script setup lang="ts">
import { gsap } from 'gsap'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { playWhenVisible } from '~/utils/visibleTween.ts'

const props = withDefaults(defineProps<{
  value: number | null | undefined
  format: (value: number) => string
  empty?: string
  duration?: number
  delay?: number
}>(), { empty: '—', duration: .65, delay: 0 })

const root = ref<HTMLElement | null>(null)
const displayed = ref(props.value ?? 0)
const finalLabel = computed(() => props.value == null ? props.empty : props.format(props.value))
let stop: (() => void) | undefined

onMounted(() => {
  let from = 0
  stop = watch(() => props.value, (target, _, cleanup) => {
    displayed.value = target ?? 0
    if (target == null) {
      from = 0
      return
    }
    const dispose = playWhenVisible(root.value!, () => {
      const start = from
      const counter = { progress: 0 }
      displayed.value = start
      return gsap.to(counter, { progress: 1, ease: 'power2.out', duration: props.duration,
        delay: props.delay, onUpdate: () => {
          from = counter.progress === 1 ? target : start + (target - start) * counter.progress
          displayed.value = from
        } })
    }, () => { displayed.value = target })
    cleanup(dispose)
  }, { immediate: true })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <span ref="root" class="counting-value">
    <span class="sr-only">{{ finalLabel }}</span>
    <span aria-hidden="true" class="counting-reserve">{{ finalLabel }}</span>
    <span aria-hidden="true">{{ value == null ? empty : format(displayed) }}</span>
  </span>
</template>

<style scoped>
.counting-value { position: relative; display: inline-grid; font-variant-numeric: tabular-nums; }
.counting-value > [aria-hidden] { grid-area: 1 / 1; }
.counting-reserve { visibility: hidden; }
</style>
