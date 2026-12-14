<script setup lang="ts">
import { gsap } from 'gsap'
import { nextTick, ref, useId, watch } from 'vue'
import { useSession } from '~/composables/useSession.ts'
import { shortAddress, useWallet } from '~/composables/useWallet.ts'

const session = useSession()
const wallet = useWallet()
const route = useRoute()
const menuId = useId()
const expanded = ref(false)
const disconnecting = ref(false)
const disclosure = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)

function close(): void {
  expanded.value = false
}

function dismissOutside(event: PointerEvent | FocusEvent): void {
  const target = event instanceof FocusEvent ? event.relatedTarget : event.target
  if (!(target instanceof Node) || !disclosure.value?.contains(target)) close()
}

function dismissEscape(event: KeyboardEvent): void {
  if (!expanded.value) return
  event.stopPropagation()
  close()
  trigger.value?.focus()
}

watch([() => route.fullPath, session.wallet], close)
watch(panel, (element, _, onCleanup) => {
  if (!element) return
  document.addEventListener('pointerdown', dismissOutside, true)
  const motion = gsap.matchMedia()
  motion.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.from(element, { opacity: 0, y: -5, duration: 0.18, ease: 'power2.out', clearProps: 'opacity,transform' })
  })
  onCleanup(() => {
    document.removeEventListener('pointerdown', dismissOutside, true)
    motion.revert()
  })
})

async function signOut(): Promise<void> {
  if (disconnecting.value) return
  disconnecting.value = true
  close()
  trigger.value?.focus()
  try {
    await wallet.logout()
  } finally {
    disconnecting.value = false
    await nextTick()
    if (document.activeElement === document.body) trigger.value?.focus()
  }
}
</script>

<template>
  <div ref="disclosure" class="relative" @focusout="dismissOutside" @keydown.esc="dismissEscape">
    <button v-if="!session.wallet.value" ref="trigger" class="btn btn-primary" @click="wallet.requestWallet()">Connect wallet</button>
    <template v-else>
      <button ref="trigger" class="btn num wallet-trigger" :aria-controls="expanded ? menuId : undefined"
        :aria-expanded="expanded" :aria-disabled="disconnecting" @click="!disconnecting && (expanded = !expanded)">
        <span class="inline-block h-2 w-2 rounded-full bg-good" aria-hidden="true"></span>
        <span class="sr-only">Connected wallet</span>
        {{ shortAddress(session.wallet.value) }}
        <span class="chevron" aria-hidden="true"></span>
      </button>
      <div v-if="expanded" :id="menuId" ref="panel" class="wallet-panel">
        <NuxtLink to="/portfolio" @click="close">Paper portfolio</NuxtLink>
        <button type="button" @click="signOut">Disconnect</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.wallet-trigger, .wallet-panel {
  border: 1px solid var(--market-glass-border);
  background: color-mix(in srgb, var(--market-surface) 80%, var(--market-glass));
  backdrop-filter: var(--market-glass-blur);
}
.chevron {
  width: .45rem;
  height: .45rem;
  margin: -.2rem .1rem 0 .25rem;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
}
.wallet-trigger[aria-expanded="true"] .chevron { transform: translateY(.2rem) rotate(225deg); }
@media (prefers-reduced-motion: no-preference) {
  .chevron { transition: transform .18s ease-out; }
}
.wallet-panel {
  position: absolute;
  inset: calc(100% + .5rem) 0 auto auto;
  width: min(13rem, calc(100vw - 2rem));
  padding: .45rem;
  border-radius: 1rem;
  box-shadow: 0 .75rem 2rem #0005;
}
.wallet-panel :is(a, button) {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding-inline: .8rem;
  border-radius: .65rem;
  font-size: .9rem;
  cursor: pointer;
}
.wallet-panel button { color: var(--color-muted); margin-top: .25rem; }
.wallet-panel :is(a, button):is(:hover, :focus-visible) {
  color: var(--market-focus);
  background: color-mix(in srgb, var(--market-focus) 10%, transparent);
}
.wallet-panel :focus-visible, .wallet-trigger:focus-visible { outline-color: var(--market-focus); }
</style>
