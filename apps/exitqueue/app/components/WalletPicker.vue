<script setup lang="ts">
import type { Wallet } from '@wallet-standard/base'
import { gsap } from 'gsap'
import { computed, ref, watch } from 'vue'
import ArtworkCover from './ArtworkCover.vue'
import { usePageReveal } from '~/composables/usePageReveal.ts'
import { isApiError } from '~/utils/client.ts'
import { useWallet, WalletError, type LoginStep } from '~/composables/useWallet.ts'

/** The app-wide wallet dialog: pick a Wallet Standard wallet, then sign the login message. */
const wallet = useWallet()
const busy = ref<string | null>(null)
const step = ref<LoginStep | null>(null)
const error = ref('')

const open = computed(() => wallet.picker.open)
const dialog = ref<HTMLDialogElement | null>(null)
const sheet = ref<HTMLElement | null>(null)
usePageReveal(sheet)

watch(open, (visible, _, cleanup) => {
  const panel = dialog.value
  if (!panel) return
  if (!visible) {
    panel.close()
    return
  }
  error.value = ''
  panel.showModal()
  const motion = gsap.matchMedia()
  motion.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.from(panel, { y: 8, duration: .25, ease: 'power2.out', clearProps: 'transform' })
  })
  cleanup(() => motion.revert())
}, { flush: 'post' })

function dismiss(): void {
  if (!busy.value) wallet.closePicker(false)
}

const stepText: Record<LoginStep, string> = {
  preparing: 'Preparing the sign-in message…',
  approve: 'Approve the sign-in message in your wallet. It costs nothing and sends no transaction.',
  completing: 'Signing you in…',
}

const messages: Record<string, string> = {
  unavailable: 'That wallet is no longer available. Reload the page and try again.',
  no_account: 'The wallet has no Solana account that can sign messages.',
  changed: 'The wallet account changed while signing. Try again.',
  bad_signature: 'The wallet returned an invalid signature.',
  identity_mismatch: 'The signed-in wallet does not match the one you picked.',
}

async function pick(provider: Wallet): Promise<void> {
  if (busy.value) return
  busy.value = provider.name
  error.value = ''
  try {
    const [account] = await wallet.connect(provider)
    await wallet.login(provider, account!, (nextStep) => (step.value = nextStep))
    wallet.closePicker(true)
  } catch (err) {
    error.value =
      err instanceof WalletError
        ? (messages[err.code] ?? 'The wallet could not sign in.')
        : isApiError(err)
          ? err.message
          : err instanceof Error && /reject|denied|cancel/i.test(err.message)
            ? 'You declined the request in your wallet.'
            : 'The wallet could not sign in.'
  } finally {
    busy.value = null
    step.value = null
  }
}
</script>

<template>
  <dialog ref="dialog" class="wallet-dialog" aria-labelledby="wallet-title" aria-describedby="wallet-description"
    @cancel.prevent="dismiss" @click.self="dismiss">
    <div v-if="open" ref="sheet" class="wallet-sheet">
      <ArtworkCover variant="magenta" class="wallet-cover">
        <h2 id="wallet-title" data-reveal>Connect a Solana wallet</h2>
        <button class="wallet-close" :disabled="busy !== null" autofocus aria-label="Close wallet picker" @click="dismiss">×</button>
      </ArtworkCover>
      <div class="wallet-body">
        <p id="wallet-description" data-reveal>Sign a free, one-time message to sign in. Paper trades use simulated funds. You approve live swaps in your wallet.</p>
        <ul v-if="wallet.wallets.value.length" class="wallet-options" aria-label="Available wallets">
          <li v-for="provider in wallet.wallets.value" :key="provider.name" data-reveal>
            <button class="wallet-option" :disabled="busy !== null" :class="{ selected: busy === provider.name }" @click="pick(provider)">
              <img :src="provider.icon" alt="" width="32" height="32" />
              <span>{{ provider.name }}</span>
              <span class="option-indicator" aria-hidden="true">{{ busy === provider.name ? '…' : '→' }}</span>
            </button>
          </li>
        </ul>
        <div v-else class="wallet-empty" data-reveal>
          <strong>No Solana wallet found</strong>
          <p>Install <a href="https://phantom.com" target="_blank" rel="noopener">Phantom</a>,
            <a href="https://solflare.com" target="_blank" rel="noopener">Solflare</a> or
            <a href="https://backpack.app" target="_blank" rel="noopener">Backpack</a>, then reload this page.</p>
        </div>
        <p role="status" aria-atomic="true"><template v-if="busy">{{ busy }} · {{ step ? stepText[step] : 'Waiting for your wallet…' }}</template></p>
        <p v-if="error" role="alert">{{ error }}</p>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.wallet-dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(29rem, calc(100% - 1.5rem));
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  color: var(--color-ink);
  border: 1px solid var(--market-glass-border);
  border-radius: 1.5rem;
  background: var(--market-glass);
  backdrop-filter: var(--market-glass-blur);
  box-shadow: 0 24px 90px #0009;
}
.wallet-dialog::backdrop { background: rgb(9 8 14 / 74%); backdrop-filter: blur(6px); }
.wallet-cover {
  display: flex;
  align-items: end;
  min-height: clamp(7.5rem, 19vh, 11rem);
  padding: 1.4rem;
  border: 0;
  border-radius: 0;
}
.wallet-cover h2 {
  max-width: 10ch;
  font-size: clamp(2.1rem, 6vw, 3rem);
  line-height: .98;
  font-weight: 600;
  letter-spacing: -.055em;
}
.wallet-close {
  position: absolute;
  top: .75rem;
  right: .75rem;
  width: 2.75rem;
  height: 2.75rem;
  border: 1px solid var(--market-glass-border);
  border-radius: 50%;
  background: var(--market-glass);
  font-size: 1.5rem;
}
.wallet-body { padding: clamp(1rem, 4vw, 1.5rem); }
#wallet-description, .wallet-empty p { color: var(--color-muted); font-size: .94rem; line-height: 1.5; }
.wallet-options { display: grid; gap: .5rem; margin-top: 1.1rem; }
.wallet-option, .wallet-empty {
  border: 1px solid var(--market-glass-border);
  background: var(--market-surface-raised);
  border-radius: 1rem;
  padding: .85rem 1rem;
}
.wallet-option { display: flex; align-items: center; gap: .8rem; width: 100%; text-align: left; overflow-wrap: anywhere; }
.wallet-option img { border-radius: .55rem; flex-shrink: 0; }
.option-indicator { margin-left: auto; }
.wallet-option:hover:enabled, .wallet-option.selected, .wallet-close:hover:enabled { border-color: var(--market-magenta-highlight); }
.wallet-dialog :focus-visible { outline: 2px solid var(--market-action); outline-offset: 2px; }
.wallet-empty, [role="alert"], [role="status"]:not(:empty) { margin-top: 1rem; }
.wallet-empty p { margin-top: .25rem; }
.wallet-empty a { color: var(--market-action); text-decoration: underline; text-underline-offset: .2em; }
[role="alert"] { color: var(--color-critical-ink); }
</style>
