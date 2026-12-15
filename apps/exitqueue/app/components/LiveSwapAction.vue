<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import type { Plan, SwapToSign } from '@eq/shared'
import { useSession } from '~/composables/useSession.ts'
import { SwapValidationError, swapValidationMessages } from '@eq/shared/swap-validation'
import { api, ApiRequestError } from '~/utils/client.ts'
import { signAndSubmit, type ActionResult } from '~/utils/swap.ts'

const props = defineProps<{ planId: string; action: 'activate' | 'exit'; symbol: string; label: string; disabled?: boolean }>()
const emit = defineEmits<{ filled: []; busy: [value: boolean] }>()
const quote = shallowRef<SwapToSign | null>(null)
const stage = ref<'ready' | 'quoting' | 'signing'>('ready')
const error = ref('')
const retry = ref(false)
const uncertain = ref(false)
const compatible = ref(false)
const blocked = ref(false)
const awaiting = ref(false)
const session = useSession()
let poll: ReturnType<typeof setTimeout> | undefined
let detached = false
onBeforeUnmount(() => { detached = true; clearTimeout(poll) })

async function follow(signature: string): Promise<void> {
  if (detached) return
  try {
    const plan = await api<Plan>(`/plans/${props.planId}`)
    const order = plan.orders.find(candidate => candidate.tx === signature)
    if (order?.status === 'filled') { awaiting.value = false; emit('filled'); return }
    if (order?.status === 'planned') {
      awaiting.value = false
      retry.value = true
      error.value = order.note ?? 'The transaction did not fill.'
      return
    }
  } catch { /* A read timeout does not change the on-chain order. */ }
  if (!detached) poll = setTimeout(() => void follow(signature), 5000)
}

function quantity(raw: string, decimals: number | null, symbol: string): string {
  if (decimals == null) return raw + ' base units of ' + symbol
  const digits = raw.padStart(decimals + 1, '0')
  const fraction = decimals ? digits.slice(-decimals).replace(/0+$/, '') : ''
  const whole = decimals ? digits.slice(0, -decimals) : digits
  return whole + (fraction ? '.' + fraction : '') + ' ' + symbol
}

async function advance(): Promise<void> {
  if (props.disabled || stage.value !== 'ready' || uncertain.value || awaiting.value || blocked.value) return
  error.value = ''
  const selected = quote.value
  stage.value = selected ? 'signing' : 'quoting'
  emit('busy', true)
  try {
    if (!selected) {
      const response = await api<ActionResult>(`/plans/${props.planId}/${props.action}`, { method: 'POST', timeoutMs: 60_000,
        body: { executionMode: compatible.value ? 'phantom_compatible' : 'managed' } })
      if (!response.toSign) throw new Error('No live quote was returned.')
      quote.value = response.toSign
      retry.value = false
      return
    }
    const result = await signAndSubmit(props.planId, selected)
    if (result.status === 'Pending' && result.signature) {
      quote.value = null
      awaiting.value = true
      void follow(result.signature)
      return
    }
    if (result.status !== 'Success') throw new Error(result.error ?? 'Jupiter reported that the swap failed.')
    emit('filled')
  } catch (cause) {
    quote.value = null
    if (cause instanceof SwapValidationError && cause.difference === 'instruction_count') {
      compatible.value = session.config.value?.phantomRecoveryEnabled === true
      blocked.value = !compatible.value
    }
    if (cause instanceof ApiRequestError && cause.code === 'incompatible_wallet_change') blocked.value = true
    retry.value = blocked.value || cause instanceof SwapValidationError ||
      (cause instanceof ApiRequestError && ['quote_expired', 'simulation_failed'].includes(cause.code ?? '')) ||
      (cause instanceof ApiRequestError && Object.hasOwn(swapValidationMessages, cause.code ?? ''))
    uncertain.value = !!selected && cause instanceof ApiRequestError && (cause.status === 0 || cause.status >= 500) && !retry.value
    const detail = blocked.value && !compatible.value ? 'This wallet changed the instructions and compatible routing is unavailable.' :
      cause instanceof Error ? cause.message : 'Unable to complete this action.'
    error.value = uncertain.value ? 'Execution status is unknown. Check your plan and wallet activity before trying again.' :
      retry.value ? 'Swap was not submitted. ' + detail : detail
  } finally {
    stage.value = 'ready'
    emit('busy', false)
  }
}
</script>

<template>
  <div class="mt-4">
    <p v-if="error" role="alert" class="mb-3 rounded-lg border border-critical p-3 text-sm">{{ error }}</p>
    <p v-if="awaiting" role="status">Awaiting confirmation on Solana…</p>
    <div v-if="quote" role="status" class="mb-3 text-sm">
      <p>Pay <b>{{ action === 'activate' ? quantity(quote.inAmount, 9, 'SOL') : quantity(quote.inAmount, quote.tokenDecimals, symbol) }}</b></p>
      <p>Estimated receive <b>{{ action === 'activate' ? quantity(quote.outAmount, quote.tokenDecimals, symbol) : quantity(quote.outAmount, 9, 'SOL') }}</b></p>
      <p v-if="quote.minimumOutAmount">Minimum receive <b>{{ action === 'activate' ? quantity(quote.minimumOutAmount, quote.tokenDecimals, symbol) : quantity(quote.minimumOutAmount, 9, 'SOL') }}</b></p>
      <p v-if="quote.maxNetworkFeeLamports">Maximum network fee <b>{{ quantity(String(quote.maxNetworkFeeLamports), 9, 'SOL') }}</b>. Token account rent may also apply.</p>
    </div>
    <button v-if="!blocked && !awaiting" type="button" class="btn" :class="action === 'exit' ? 'btn-danger' : 'btn-primary w-full'" :disabled="disabled || stage !== 'ready' || uncertain" @click="advance">
      {{ stage === 'quoting' ? 'Getting quote…' : stage === 'signing' ? 'Approving swap…' : quote ? (compatible ? 'Review and sign in Phantom' : 'Review and sign in wallet') : compatible ? 'Get Phantom-compatible quote' : retry ? 'Get a new quote' : label }}
    </button>
  </div>
</template>
